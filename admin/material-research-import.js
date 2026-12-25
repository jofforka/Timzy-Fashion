/* Sourcing-only materials. No price, stock, publication, or update path. */
(function (root) {
  "use strict";
  const normalize = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function validate(manifest) {
    if (manifest?.schemaVersion !== 1 || !Array.isArray(manifest.products) || manifest.products.length !== 6) throw Error("Invalid research catalogue.");
    const ids = new Set();
    return manifest.products.map(row => {
      const source = row.imageSource;
      if (!/^tf-research-[a-z0-9-]+$/.test(row.id || "") || ids.has(row.id) || typeof row.name !== "string" || !row.name.trim() ||
          row.status !== "Draft" || row.category !== "Fabrics" || row.storeSection !== "materials" || row.productType !== "Fabric / Material" ||
          row.price !== null || row.salePrice !== null || row.stockOnHand !== null || row.sizes !== "" || !Array.isArray(row.variants) || row.variants.length !== 0 ||
          typeof row.description !== "string" || !Array.isArray(row.aliases) || row.aliases.some(alias => !normalize(alias)) ||
          !Array.isArray(row.images) || row.images.length !== 1 || row.image1 !== row.images[0] ||
          row.image1 !== "assets/img/materials/research/" + row.id.slice("tf-research-".length) + ".webp" ||
          !source || !source.author || !source.license || !source.credit || !source.changes ||
          !/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(source.sourcePage || "") ||
          !/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(source.sourceImage || "") ||
          !/^https:\/\/creativecommons\.org\//.test(source.licenseUrl || "") ||
          !/^[a-f0-9]{64}$/.test(source.sourceSha256 || "") || !/^[a-f0-9]{64}$/.test(source.outputSha256 || "")) throw Error("Invalid research entry.");
      ids.add(row.id);
      return row;
    });
  }
  const isMaterial = product => ["fabric","fabrics","material","materials","fabric material"].includes(normalize(product.category)) ||
    normalize(product.storeSection) === "materials" || normalize(product.productType) === "fabric material";
  function duplicate(row, doc) {
    const existing = doc.data();
    if (doc.id === row.id || normalize(existing.sku) === normalize(row.sku) || normalize(existing.name) === normalize(row.name)) return true;
    const name = " " + normalize(existing.name || existing.productName) + " ";
    return isMaterial(existing) && row.aliases.some(alias => name.includes(" " + normalize(alias) + " "));
  }
  function documentFor(row, timestamp) {
    const reference = "Reference photograph, not actual Timzy stock. Confirm physical sample, fibre specification, price and availability before publication. ";
    const credit = row.imageSource.credit + ". " + row.imageSource.changes;
    return {
      name: row.name, sku: row.sku, category: "Fabrics", storeSection: "materials", productType: "Fabric / Material",
      status: "Draft", price: null, salePrice: null, stockOnHand: null, sizes: "", variants: [],
      images: [row.image1], image1: row.image1, measurementRequired: false, featured: false,
      description: row.description + "\n\n" + reference + credit, imageSource: credit,
      tags: "Sourcing review; not confirmed available", createdAt: timestamp, updatedAt: timestamp
    };
  }
  async function createOnly({db, collection, manifest, timestamp, check}) {
    const rows = validate(manifest);
    check();
    const current = await collection.get();
    check();
    const candidates = rows.filter(row => !current.docs.some(doc => duplicate(row, doc)));
    if (!candidates.length) return {created: 0, skipped: rows.length};
    return db.runTransaction(async transaction => {
      check();
      const refs = candidates.map(row => collection.doc(row.id));
      const snapshots = await Promise.all(refs.map(ref => transaction.get(ref)));
      check();
      let created = 0;
      snapshots.forEach((snapshot, i) => {
        if (!snapshot.exists) {
          transaction.set(refs[i], documentFor(candidates[i], timestamp()));
          created++;
        }
      });
      return {created, skipped: rows.length - created};
    });
  }
  const api = {validate, duplicate, documentFor, createOnly};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TimzyMaterialResearch = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
