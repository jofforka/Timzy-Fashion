import bpy, math, sys, bmesh
from mathutils import Vector, Quaternion, Matrix, Euler
from pathlib import Path
from math import radians
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
root=Path('assets/models').resolve()
def imp(name):
 old=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(root/name));return set(bpy.data.objects)-old
avatar=imp('timzy-male-avatar.glb'); wardrobe=imp('timzy-wardrobe.glb'); robe=imp('timzy-agbada.glb')
arm=next(o for o in avatar if o.type=='ARMATURE');
# Match the WebGL fitting pose, rotating about shoulder joints in world axes.
for side,angle in [('L',-.24),('R',.24)]:
 p=arm.pose.bones.get('upperarm01.'+side)
 if p:
  world=arm.matrix_world @ p.matrix; pivot=world.translation.copy();
  Rg=Euler((.25,0,angle),'XYZ').to_matrix(); C=Matrix(((1,0,0),(0,0,-1),(0,1,0)));R=(C@Rg@C.inverted()).to_4x4(); p.matrix=arm.matrix_world.inverted() @ Matrix.Translation(pivot) @ R @ Matrix.Translation(-pivot) @ world
bpy.context.view_layer.update()
# Retail display mannequin finish, no implied human identity or photoreal fit.
mat=bpy.data.materials.new('Warm graphite mannequin');mat.use_nodes=True;pr=mat.node_tree.nodes.get('Principled BSDF');pr.inputs['Base Color'].default_value=(.16,.115,.08,1);pr.inputs['Roughness'].default_value=.47
for o in avatar:
 if o.type=='MESH' and o.name.startswith('base_male'):
  for i in range(len(o.data.materials)):o.data.materials[i]=mat
 if o.name=='Icosphere':o.hide_render=True
# Cloth subtle weave and roughness on wardrobe, retain original robe pattern.
for o in wardrobe:
 if o.type!='MESH':continue
 for m in o.data.materials:
  if not m or not m.use_nodes:continue
  p=m.node_tree.nodes.get('Principled BSDF')
  if not p:continue
  if m.name.startswith('Main fabric'):
   p.inputs['Base Color'].default_value=(.67,.55,.36,1) if ('tunic' in m.name or 'polo' in m.name or 'tailoring' in m.name) else (.035,.04,.045,1)
   p.inputs['Roughness'].default_value=.73
   p.inputs['Sheen Weight'].default_value=.18
   tc=m.node_tree.nodes.new('ShaderNodeTexCoord');noise=m.node_tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=420;noise.inputs['Detail'].default_value=2; bump=m.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.15;bump.inputs['Distance'].default_value=.002;m.node_tree.links.new(tc.outputs['Object'],noise.inputs['Vector']);m.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs['Normal'],p.inputs['Normal'])

def children(name):
 o=bpy.data.objects.get(name);return set(o.children_recursive)|{o} if o else set()
long=children('LongTunic');short=children('ShortTunic');polo=children('PoloShirt');pants=children('Trousers');shoes=children('Shoes')
# Authored fitted sleeve surfaces following the avatar's posed anatomical joints.
from mathutils import geometry
sleeves=set()
for side in [-1,1]:
 centers=[Vector((side*x,y,z)) for x,y,z in [(0.105,-.019,1.413),(.202,-.018,1.413),(.265,.005,1.31),(.323,.027,1.21),(.369,-.046,1.105),(.417,-.125,1.005)]]
 radii=[.068,.092,.082,.074,.066,.055]; verts=[]; faces=[];steps=30;sides=36
 for i in range(steps+1):
  t=i/steps*(len(centers)-1);seg=min(int(t),len(centers)-2);f=t-seg
  a0=centers[max(0,seg-1)];a1=centers[seg];a2=centers[seg+1];a3=centers[min(len(centers)-1,seg+2)]
  c=.5*((2*a1)+(-a0+a2)*f+(2*a0-5*a1+4*a2-a3)*f*f+(-a0+3*a1-3*a2+a3)*f*f*f)
  r=radii[seg]*(1-f)+radii[seg+1]*f
  tangent=(.5*((-a0+a2)+2*(2*a0-5*a1+4*a2-a3)*f+3*(-a0+3*a1-3*a2+a3)*f*f)).normalized();u=tangent.cross(Vector((0,1,0))).normalized();v=tangent.cross(u).normalized()
  # Gentle cloth folds and turned cuff, not simulated cloth physics.
  for j in range(sides):
   a=2*math.pi*j/sides;rr=r*(1+.012*math.sin(a*5+i*.48)+.007*math.cos(a*9-i*.65));rr+=.0025*math.exp(-((i-29)/1.25)**2);verts.append(c+rr*(u*math.cos(a)+v*math.sin(a)))
  if i:
   for j in range(sides):faces.append(((i-1)*sides+j,(i-1)*sides+(j+1)%sides,i*sides+(j+1)%sides,i*sides+j))
 mesh=bpy.data.meshes.new('Fitted sleeve surface');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('TailoredSleeve'+str(side),mesh);bpy.context.collection.objects.link(o);m=bpy.data.materials.get('Main fabric tunic');o.data.materials.append(m)
 for f in mesh.polygons:f.use_smooth=True
 sleeves.add(o)
# Refine the original trouser mesh rather than display the bulky default knees.
source=next(o for o in pants if o.type=='MESH');tailored=source.copy();tailored.data=source.data.copy();tailored.name='TailoredTrousers';tailored.parent=None;tailored.matrix_world=source.matrix_world.copy();bpy.context.collection.objects.link(tailored)
world=[tailored.matrix_world@v.co for v in tailored.data.vertices];inv=tailored.matrix_world.inverted()
for side in [-1,1]:
 bins=[]
 for i in range(14):
  level=.085+i*.05;ps=[v for v in world if side*v.x>0 and abs(v.z-level)<.042]
  if not ps:bins.append(None);continue
  loX=min(v.x for v in ps);hiX=max(v.x for v in ps);loY=min(v.y for v in ps);hiY=max(v.y for v in ps);bins.append(((loX+hiX)*.5,(loY+hiY)*.5,max((hiX-loX)*.5,.02),max((hiY-loY)*.5,.02)))
 for idx,v in enumerate(world):
  if side*v.x<=0 or not .085<=v.z<.735:continue
  j=min(12,max(0,int((v.z-.085)/.05)));a=bins[j];b=bins[j+1]
  if not a or not b:continue
  f=min(1,max(0,(v.z-(.085+j*.05))/.05));cx,cy,rx,ry=[a[k]*(1-f)+b[k]*f for k in range(4)]
  # Gradual taper and retain a little of the original creasing.
  blend=min(1,max(0,(.73-v.z)/.18));t=max(0,min(1,(v.z-.085)/.65));targetX=.058+.051*t;targetY=.065+.046*t
  sx=1-blend*.82*(1-min(1.15,targetX/rx));sy=1-blend*.82*(1-min(1.12,targetY/ry));tailored.data.vertices[idx].co=inv@Vector((cx+(v.x-cx)*sx,cy+(v.y-cy)*sy,v.z))
for f in tailored.data.polygons:f.use_smooth=True
pants={tailored};wardrobe.add(tailored)
# Export original authored sleeve and refined trouser geometry in the avatar coordinate system.
bpy.ops.object.select_all(action='DESELECT')
for o in sleeves|{tailored}:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(Path('assets/models/timzy-tailored-fit.glb').resolve()),export_format='GLB',use_selection=True,export_materials='EXPORT')
wardrobe|=sleeves
long={o for o in long if 'long sleeve' not in o.name}|sleeves
short={o for o in short if 'long sleeve' not in o.name}|sleeves

# floor, camera, photographic softbox lighting
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.002));floor=bpy.context.object;fm=bpy.data.materials.new('Atelier backdrop');fm.diffuse_color=(.32,.28,.23,1);fm.use_nodes=True;fm.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.32,.28,.23,1);fm.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.8;floor.data.materials.append(fm)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=32;scene.cycles.use_denoising=False;scene.render.resolution_x=480;scene.render.resolution_y=640;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.world.color=(.23,.23,.23);scene.view_settings.view_transform='AgX'
def area(name,loc,power,size):
 bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.name=name;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
area('Key',(-2,-4,4),520,3.2);area('Fill',(2,-2,2.5),260,3.5);area('Rim',(1,2,3.5),350,2.5)
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=2.17
out=Path(__import__('os').environ.get('TIMZY_PREVIEW_OUT','/tmp/timzy-render'));out.mkdir(exist_ok=True)
skin_original={o:o.data for o in avatar if o.type=='MESH' and o.name.startswith('base_male')}
def mask_body(style):
 for o,original in skin_original.items():
  if o.data!=original:
   old=o.data;o.data=original
   if old.users==0:bpy.data.meshes.remove(old)
  mesh=original.copy();o.data=mesh;bm=bmesh.new();bm.from_mesh(mesh)
  def keep(v):
   x,y,z=o.matrix_world@v.co
   return z>=1.535 or (abs(x)>= (.31 if style=='polo' else .43) and .85<=z<= (1.48 if style=='polo' else 1.20))
  bmesh.ops.delete(bm,geom=[f for f in bm.faces if not all(keep(v) for v in f.verts)],context='FACES_ONLY');bm.to_mesh(mesh);bm.free();mesh.update()
# Color mask for the main fabric only: trims and mannequin stay untouched.
for o in wardrobe|robe:
 if o.type!='MESH':continue
 for m in o.data.materials:
  if m and (m.name.startswith('Main fabric tunic') or m.name.startswith('Main fabric polo') or m.name.startswith('Main fabric tailoring') or m.name=='Main fabric'):
   m.pass_index=1
scene.view_layers[0].use_pass_material_index=True
scene.use_nodes=True;nt=scene.node_tree;nt.nodes.clear();rl=nt.nodes.new('CompositorNodeRLayers');com=nt.nodes.new('CompositorNodeComposite');nt.links.new(rl.outputs['Image'],com.inputs['Image']);mask=nt.nodes.new('CompositorNodeIDMask');mask.index=1;mask.use_antialiasing=True;nt.links.new(rl.outputs['IndexMA'],mask.inputs['ID value']);outmask=nt.nodes.new('CompositorNodeOutputFile');outmask.base_path=str(out);outmask.format.file_format='PNG';outmask.format.color_mode='BW';nt.links.new(mask.outputs['Alpha'],outmask.inputs[0]);
styles=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['long','agbada']
for style in styles:
 visible=(long if style=='long' else short if style=='short' else polo if style=='polo' else set()) | pants | shoes if style!='agbada' else shoes
 mask_body(style)
 for o in wardrobe:o.hide_render=o not in visible
 for o in robe:o.hide_render=style!='agbada'
 for angle in [0] if len(styles)<=2 else [0,90,180]:
  rad=math.radians(angle);cam.location=(math.sin(rad)*5,-math.cos(rad)*5,1.00);cam.rotation_euler=(Vector((0,0,.9))-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(out/f'{style}-{angle}.png');outmask.file_slots[0].path=f'{style}-{angle}-mask-';bpy.ops.render.render(write_still=True);print('RENDERED',style,angle,flush=True)
