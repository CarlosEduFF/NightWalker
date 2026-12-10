# Exporta a máscara e os chifres modelados no Blender (cabeca.blend) como um .glb só com essas duas peças.
# O encaixe na cabeça do personagem é feito por tools/fundir-glb.mjs (mantém o esqueleto do gerador intacto).
# blender -b --python tools/blender/montar.py -- <cabeca.blend> <partes.glb>
import bpy, sys
CAB, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(CAB, link=False) as (src, dst):
    dst.objects = list(src.objects)
horns, mask = [], []
for ob in dst.objects:
    if ob is None or ob.type != 'MESH' or ob.name.startswith('Cabeca'): continue
    bpy.context.collection.objects.link(ob)
    (horns if ob.name.startswith(('chifre', 'anel')) else mask).append(ob)

def junta(lst, nome):
    with bpy.context.temp_override(active_object=lst[0], object=lst[0], selected_objects=lst, selected_editable_objects=lst):
        bpy.ops.object.join()
    ob = lst[0]; ob.name = nome; ob.data.name = nome
junta(mask, 'Mascara'); junta(horns, 'Chifres')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=False, export_yup=True,
                          export_animations=False, export_cameras=False, export_lights=False)
print('OK partes', OUT)
