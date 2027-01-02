/* Explicit category references only. Never loads or copies external media. */
(function(root) {
  "use strict";
  const placeholder="assets/img/materials/sample-photo-pending.svg";
  const sources=Object.freeze({
    "high-target":Object.freeze({
      name:"High Target",pending:true,referencePhoto:"assets/img/material-references/wax-print-category.jpg",referenceCaption:"African wax-print category photograph only; no pattern or manufacturer is verified as Timzy High Target.",
      label:"Phoenix Hitarget product example (photo and video gallery)",
      url:"https://phoenixhitarget.net/product/10046/"
    }),
    "hollandis":Object.freeze({
      name:"Hollandis",pending:true,referencePhoto:"assets/img/material-references/dutch-wax-historical.jpg",referenceCaption:"Historical 1922 Dutch wax example from Cooper Hewitt (gift of Vlisco); not a current SKU or a Timzy Hollandis sample.",
      label:"Wellborn Fabrics Hollandais category examples",
      url:"https://wellbornfabrics.com.ng/c/hollandais/"
    }),
    adire:Object.freeze({name:"Adire",label:"Watch Adire-Batik yardage making",url:"https://commons.wikimedia.org/wiki/File:How_to_make_Adire-Batik_infusion_yardage.webm",credit:"ABORISADEADETONA · CC BY-SA 4.0",license:"https://creativecommons.org/licenses/by-sa/4.0/"}),
    jonkoso:Object.freeze({name:"JONKOSO",label:"Watch a Jonkoso cutting tutorial",url:"https://www.youtube.com/watch?v=t3Mh9gmI9H8",credit:"External tutorial on polished cotton (Jonkoso); fibre may vary."}),
    "tf-research-aso-oke":Object.freeze({name:"Aso Oke Woven Fabric",label:"See Aso Oke museum videos and images",url:"https://www.slam.org/audio/aso-oke-prestige-cloth-from-nigeria/?stop=3",credit:"Saint Louis Art Museum · Tony Agbapuonwu"}),
    "tf-research-guipure":Object.freeze({name:"Guipure Lace Fabric",label:"Watch a guipure lace fabric showcase",url:"https://www.youtube.com/watch?v=t1U6rlwjnC8",credit:"Maximus Tecidos"}),
    "tf-research-jacquard":Object.freeze({name:"Patterned Jacquard Fabric",label:"Watch a jacquard loom in action",url:"https://commons.wikimedia.org/wiki/File:Jacquard_weefgetouw_in_actie.webm",credit:"Remko de Keijzer · CC BY-SA 4.0",license:"https://creativecommons.org/licenses/by-sa/4.0/"}),
    "tf-research-linen":Object.freeze({name:"Woven Linen Fabric",label:"Watch a linen fabric showcase",url:"https://www.youtube.com/watch?v=SOKsyw3I4J8",credit:"Minerva"}),
    "tf-research-seersucker":Object.freeze({name:"Striped Seersucker Fabric",label:"See seersucker fabric examples",url:"https://www.youtube.com/watch?v=WPUhP-U_YfU",credit:"Surplus Fabrics"}),
    "tf-research-velvet":Object.freeze({name:"Velvet Fabric",label:"Watch a crush velvet fabric showcase",url:"https://www.youtube.com/watch?v=gu0Gz1BJzgE",credit:"Minerva · crush velvet example"}),
    "tf-research-corduroy":Object.freeze({name:"Corduroy Fabric",label:"Watch a corduroy fabric showcase",url:"https://www.youtube.com/watch?v=bKS6BeDjGE8",credit:"Minerva"}),
    "tf-research-chambray":Object.freeze({name:"Chambray Fabric",label:"Watch a chambray fabric showcase",url:"https://www.youtube.com/watch?v=N6P3VcZeYi8",credit:"Minerva"}),
    "tf-research-charmeuse":Object.freeze({name:"Charmeuse Satin Fabric",label:"See silk charmeuse in motion",url:"https://www.youtube.com/watch?v=S6zYJBaJLyk",credit:"Mood Fabrics · silk example, not a fibre claim for Timzy"}),
    "tf-research-organza":Object.freeze({name:"Organza Fabric",label:"See silk organza in motion",url:"https://www.youtube.com/watch?v=xRDOTe3W1Xg",credit:"Mood Fabrics · silk example, not a fibre claim for Timzy"}),
    "tf-research-denim":Object.freeze({name:"Denim Fabric",label:"Watch a denim and chambray fabric showcase",url:"https://www.youtube.com/watch?v=ekj52tGh-1A",credit:"Minerva"})
  });
  function sourceFor(p) {
    if (!p || p.status!=="Published" || p.category!=="Fabrics" || p.raw?.sampleListing || !Object.hasOwn(sources,p.id)) return null;
    const s=sources[p.id];
    return p.name===s.name && (!s.pending || (p.images?.length===1 && (p.images[0]===placeholder || (p.images[0]===s.referencePhoto&&p.badge==="Reference image · enquiry only")))) ? s : null;
  }
  const api={sourceFor,placeholder};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(!root?.document?.body.classList.contains("page-product") || !root.Timzy) return;
  const app=root.Timzy, doc=root.document, init=app.product.init.bind(app.product);
  app.product.init=()=>{
    init();
    const id=new URLSearchParams(root.location.search).get("id");
    const p=app.products.find(product=>String(product.id)===id);
    const source=sourceFor(p);
    const detail=doc.querySelector("#productDetails .detail-card");
    if(!detail||!p)return;
    const main=doc.querySelector("#mainImage");
    const isReference=p.badge==="Reference image · enquiry only";
    const isConcept=p.badge==="Design concept · enquiry only";
    // A newly published reference (even with an entered retail quote or stock count)
    // remains illustrative until the owner supplies and confirms the real sample.
    // Named pending samples retain their more specific caption below.
    if(main&&(isReference||isConcept)&&!source?.pending){
      const notice=isConcept
        ?"Illustrative design concept, not a photograph of a finished Timzy garment."
        :/^(fabrics?|materials?)$/i.test(p.category)
          ?(/AI.generated|AI-generated/i.test(String(p.raw?.imageSource||p.imageSource||""))?"Illustrative catalogue image, not an actual stock photograph. Exact Timzy sample photograph pending.":"Reference photograph only. Exact Timzy sample photograph pending.")
          :"Reference photograph only, not a photograph of a finished Timzy garment.";
      const labelImage=()=>{main.alt=p.name+" — "+notice;};
      labelImage();
      main.dataset.zoomReady="true";
      doc.querySelector("#productDetails .fabric-zoom-trigger")?.remove();
      const caption=doc.createElement("p");caption.className="reference-photo-caption";caption.setAttribute("role","note");caption.textContent=notice;
      const gallery=main.closest(".gallery-main");if(gallery)gallery.after(caption);else main.after(caption);
      doc.querySelector("#fabricColor")?.addEventListener("change",labelImage);
      doc.querySelectorAll("#productDetails .thumbs img").forEach(img=>{img.alt=p.name+" — "+notice;});
      const lead=detail.querySelector(".lead");
      if(isReference&&lead) lead.textContent=lead.textContent.replace("before publication.","before ordering.");
    }
    if(!source)return;
    if(source.pending && main){
      main.alt=p.images?.[0]===source.referencePhoto?source.referenceCaption+" Exact Timzy sample photograph pending.":"Exact sample photograph pending. Enquire with Timzy.";
      main.dataset.zoomReady="true";
      // Never substitute a garment photograph if the neutral asset fails.
      main.removeAttribute("onerror");
    }
    if(source.pending){
      doc.querySelector("#productDetails .thumbs")?.remove();
      doc.querySelector("#productDetails .fabric-zoom-trigger")?.remove();
      if(main && p.images?.[0]===source.referencePhoto){
        const caption=doc.createElement("p");caption.className="reference-photo-caption";caption.setAttribute("role","note");
        caption.textContent=source.referenceCaption+" Exact Timzy sample photograph pending.";
        const gallery=main.closest(".gallery-main");if(gallery)gallery.after(caption);else main.after(caption);
      }
    }
    const panel=doc.createElement("section");
    panel.className="material-studio";
    panel.setAttribute("aria-label","External material reference");
    const heading=doc.createElement("h2");
    heading.textContent=source.pending?"External reference · exact sample pending":"Learn about this fabric";
    const note=doc.createElement("p");
    note.textContent=source.pending?"This source shows the material category, not Timzy stock or the confirmed brand, colour or print of your order. Ask Timzy for an exact sample photograph. No purchase or supplier relationship is implied.":"Independent educational reference about this fabric type, not a video of the actual Timzy sample. Confirm the specific fibre, shade, finish and movement with Timzy. No purchase or supplier relationship is implied.";
    const link=doc.createElement("a");
    link.className="btn btn-outline";
    link.href=source.url;
    link.target="_blank";
    link.rel="noopener noreferrer";
    link.textContent=source.label+" ↗";
    panel.append(heading,note,link);
    if(source.credit){
      const credit=doc.createElement("p");
      credit.className="studio-muted";
      credit.textContent="Source: "+source.credit;
      if(source.license) {
        const license=doc.createElement("a");
        license.href=source.license;license.target="_blank";license.rel="noopener noreferrer";license.textContent=" · Licence";
        credit.append(license);
      }
      panel.append(credit);
    }
    detail.querySelector(".product-purchase")?.after(panel);
    if(!panel.isConnected)detail.append(panel);
  };
})(typeof window==="undefined"?null:window);

