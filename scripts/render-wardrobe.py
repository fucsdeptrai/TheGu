"""Bake aligned transparent wardrobe layers with Blender's background renderer."""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


ANGLES = (-90, -45, 0, 45, 90)
SHOES = ('re-play', 'wabi', 'sabi', 'uy-linh-moc', 'uyen-moc')


def material(name, color, roughness=.7, metallic=0):
    def linear(channel):
        return channel / 12.92 if channel <= .04045 else ((channel + .055) / 1.055) ** 2.4

    rgb = tuple(linear(int(color[i:i + 2], 16) / 255) for i in (0, 2, 4))
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*rgb, 1)
    result.use_nodes = True
    bsdf = result.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return result


def finish(obj, target, surface):
    for collection in tuple(obj.users_collection):
        collection.objects.unlink(obj)
    target.objects.link(obj)
    obj.data.materials.append(surface)
    if obj.type == 'MESH':
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    return obj


def ellipsoid(target, surface, position, size, tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=position)
    obj = bpy.context.object
    obj.scale = size
    obj.rotation_euler.y = tilt
    return finish(obj, target, surface)


def loft(target, surface, rows, pleats=0):
    """Rows define height, center and radii of the horizontal cross sections."""
    sides = 48
    vertices = []
    for height, x, y, width, depth in rows:
        for i in range(sides):
            theta = 2 * math.pi * i / sides
            fold = 1 + pleats * math.cos(12 * theta)
            vertices.append((x + width * math.cos(theta) * fold, y + depth * math.sin(theta) * fold, height))
    faces = []
    for offset in range(0, len(vertices) - sides, sides):
        for i in range(sides):
            next_i = (i + 1) % sides
            faces.append((offset + i, offset + next_i, offset + sides + next_i, offset + sides + i))
    faces.extend((tuple(reversed(range(sides))), tuple(range(len(vertices) - sides, len(vertices)))))
    mesh = bpy.data.meshes.new(target.name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(target.name, mesh)
    finish(obj, target, surface)
    return obj


def band(target, surface, points, thickness):
    curve = bpy.data.curves.new(target.name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = thickness
    curve.bevel_resolution = 3
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points) - 1)
    for point, coordinate in zip(spline.bezier_points, points):
        point.co = coordinate
        point.handle_left_type = point.handle_right_type = 'AUTO'
    finish(bpy.data.objects.new(target.name, curve), target, surface)


def sew(target):
    """Fuse overlapping fabric panels into one softly joined garment."""
    bpy.ops.object.select_all(action='DESELECT')
    panels = [obj for obj in target.objects if obj.type == 'MESH']
    for panel in panels:
        panel.select_set(True)
    bpy.context.view_layer.objects.active = panels[0]
    bpy.ops.object.join()
    garment = bpy.context.object
    remesh = garment.modifiers.new('Ghép mảnh vải', 'REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = .006
    remesh.use_smooth_shade = True
    smoothing = garment.modifiers.new('Làm mềm đường ghép', 'SMOOTH')
    smoothing.factor = .80
    smoothing.iterations = 3


def collection(name):
    result = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(result)
    return result


def make_wardrobe(wide, surfaces, include_all):
    names = ('body', 'ao-linen', 'quan-den')
    if include_all:
        names += ('ao-denim', 'ao-nau', 'vay-lua', 'quan-cham', 'tui-da', 'khuyen-vang', 'kep-toc')
    layers = {name: collection(name) for name in names}
    def add_loft(name, shade, rows, pleats=0):
        return loft(layers[name], surfaces[shade], rows, pleats)

    hip = 1.22 if wide else 1
    chest = 1.115 if wide else 1
    waist = 1.25 if wide else 1
    arm_space = .035 if wide else 0
    body = layers['body']
    skin = surfaces['skin']
    hair = surfaces['hair']

    torso = [(.76, 0, .02, .115 * hip, .085), (.84, 0, .02, .17 * hip, .106 * hip),
             (.93, 0, .019, .156 * hip, .098 * hip), (1.00, 0, .014, .132 * waist, .089 * waist),
             (1.12, 0, .004, .145 * waist, .099 * chest), (1.24, 0, -.008, .169 * chest, .112 * chest),
             (1.33, 0, .002, .182 * chest, .088 * chest), (1.39, 0, .006, .174 * chest, .068 * chest),
             (1.43, 0, .007, .065, .055)]
    add_loft('body', 'skin', torso)
    ellipsoid(body, skin, (0, .005, 1.445), (.044, .046, .095))
    ellipsoid(body, skin, (0, -.016, 1.583), (.078, .079, .111))
    ellipsoid(body, hair, (0, .032, 1.626), (.083, .077, .101))
    ellipsoid(body, hair, (0, .094, 1.615), (.054, .05, .057))

    for side in (-1, 1):
        ellipsoid(body, skin, (side * .079, -.009, 1.575), (.012, .023, .029))
        hand_x = side * (.29 + arm_space)
        arm = [(.675, hand_x, -.026, .02, .021), (.79, side * (.265 + arm_space), -.015, .027, .029),
               (.91, side * (.236 + arm_space), -.004, .037 * chest, .04 * chest),
               (1.02, side * (.219 + arm_space), .013, .04 * chest, .042 * chest),
               (1.17, side * (.194 + arm_space), .012, .045 * chest, .049 * chest),
               (1.28, side * (.178 + arm_space), .006, .052 * chest, .052 * chest),
               (1.35, side * (.164 + arm_space), .004, .038, .038)]
        add_loft('body', 'skin', arm)
        ellipsoid(body, skin, (hand_x, -.031, .66), (.025, .021, .047), side * -.13)
        leg = [(.065, side * .077, .016, .028, .029), (.18, side * .079, .011, .031, .034),
               (.305, side * .080, .014, .044, .046), (.453, side * .081, .008, .042, .05),
               (.595, side * .083, .013, .059 * hip, .065 * hip), (.75, side * .083, .018, .076 * hip, .084 * hip),
               (.81, side * .078, .023, .069 * hip, .072 * hip)]
        add_loft('body', 'skin', leg)
        ellipsoid(body, skin, (side * .077, -.052, .076), (.035, .080, .024))

    def shirt(name, shade, extra, neck):
        rows = [(z, x, y, w + extra, d + extra) for z, x, y, w, d in torso if z >= .93 and z < 1.43]
        rows.append((1.421, 0, .004, neck, .066))
        return add_loft(name, shade, rows)

    shirt('ao-linen', 'linen', .013, .060)
    for side in (-1, 1):
        sleeve_x = side * (.184 + arm_space)
        add_loft('ao-linen', 'linen', [(1.19, sleeve_x, .006, .063, .065),
                 (1.23, sleeve_x, .007, .073, .064), (1.30, side * (.176 + arm_space), .006, .077, .070),
                 (1.36, side * (.165 + arm_space), .005, .053, .050)])
    sew(layers['ao-linen'])
    band(layers['ao-linen'], surfaces['stitch'], [(0, -.124 * chest - .021, 1.025),
         (0, -.124 * chest - .021, 1.20), (0, -.090, 1.36)], .0018)

    def pants(name, shade, flare):
        for side in (-1, 1):
            add_loft(name, shade, [(.122, side * (.082 + (.012 if flare else 0)), .010, .051 + flare, .056 + flare),
                     (.29, side * .088, .014, .056 + flare * .72, .060 + flare * .6),
                     (.45, side * .088, .012, .057 + flare * .36, .063 + flare * .4),
                     (.62, side * .084, .018, .073 * hip, .079 * hip),
                     (.77, side * .082, .020, .088 * hip, .10 * hip),
                     (.84, side * .073, .021, .085 * hip, .115 * hip)])
        add_loft(name, shade, [(.71, 0, .020, .147 * hip, .094 * hip), (.81, 0, .02, .181 * hip, .121 * hip),
                 (.895, 0, .017, .174 * hip, .113 * hip), (.966, 0, .013, .149 * waist, .105 * waist),
                 (1.005, 0, .013, .143 * waist, .100 * waist)])
        sew(layers[name])

    pants('quan-den', 'black', .004)
    if not include_all:
        return layers

    shirt('ao-denim', 'denim', .027, .055)
    for side in (-1, 1):
        add_loft('ao-denim', 'denim', [(.82, side * (.26 + arm_space), -.015, .038, .044),
                 (.93, side * (.238 + arm_space), -.004, .05, .052), (1.09, side * (.217 + arm_space), .011, .058, .060),
                 (1.22, side * (.195 + arm_space), .011, .073, .069), (1.34, side * (.167 + arm_space), .004, .072, .070)])
    sew(layers['ao-denim'])
    for side in (-1, 1):
        ellipsoid(layers['ao-denim'], surfaces['denim-edge'], (side * .089, -.11 * chest, 1.18), (.037, .014, .036))
    for level in (1.04, 1.14, 1.24, 1.33):
        ellipsoid(layers['ao-denim'], surfaces['gold'], (0, -(.13 * chest if wide else .135), level),
                  (.006, .009, .006))

    add_loft('ao-nau', 'cocoa', [(.938, 0, .01, .157 * hip, .110 * hip), (1.01, 0, .01, .144 * waist, .103 * waist),
             (1.14, 0, .001, .160 * chest, .113 * chest), (1.26, 0, -.007, .174 * chest, .119 * chest),
             (1.312, 0, -.005, .168 * chest, .094 * chest)])
    for side in (-1, 1):
        band(layers['ao-nau'], surfaces['cocoa'], [(side * .119 * chest, -.078 * chest, 1.295),
             (side * .134 * chest, -.029, 1.408), (side * .130 * chest, .038, 1.382),
             (side * .125 * chest, .085, 1.305)], .016)

    add_loft('vay-lua', 'silk', [(.299, 0, .012, .273 * hip, .156 * hip), (.325, 0, .012, .271 * hip, .154 * hip),
             (.54, 0, .018, .239 * hip, .145 * hip), (.74, 0, .019, .198 * hip, .134 * hip),
             (.875, 0, .016, .178 * hip, .116 * hip), (.975, 0, .014, .151 * waist, .110 * waist),
             (1.01, 0, .01, .147 * waist, .104 * waist)], .046)

    pants('quan-cham', 'indigo', .031)
    bag_x = .31 + arm_space
    add_loft('tui-da', 'leather', [(.414, bag_x, -.052, .069, .032), (.434, bag_x, -.055, .080, .041),
             (.511, bag_x, -.055, .081, .044), (.549, bag_x, -.055, .067, .041),
             (.562, bag_x, -.056, .059, .030)])
    band(layers['tui-da'], surfaces['leather'], [(bag_x - .055, -.061, .538), (bag_x - .038, -.056, .627),
         (bag_x + .026, -.051, .654), (bag_x + .059, -.049, .548)], .009)
    ellipsoid(layers['tui-da'], surfaces['gold'], (bag_x, -.099, .487), (.014, .007, .009))

    for side in (-1, 1):
        points = [(side * .087, -.012 + .019 * math.cos(i * math.pi / 4), 1.532 + .026 * math.sin(i * math.pi / 4))
                  for i in range(9)]
        band(layers['khuyen-vang'], surfaces['gold'], points, .004)
    for height in (1.641, 1.653):
        ellipsoid(layers['kep-toc'], surfaces['ivory'], (-.075, .015, height), (.008, .043, .006), -.25)

    return layers


def import_shoes(source, ids):
    output = {}
    for name in ids:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(source / f'{name}.glb'))
        imported = set(bpy.data.objects) - before
        meshes = [obj for obj in imported if obj.type == 'MESH']
        points = [obj.matrix_world @ Vector(point) for obj in meshes for point in obj.bound_box]
        low = Vector(tuple(min(p[i] for p in points) for i in range(3)))
        high = Vector(tuple(max(p[i] for p in points) for i in range(3)))
        center = ((low.x + high.x) / 2, (low.y + high.y) / 2, low.z)
        scale = .244 / (high.x - low.x)
        normalized = Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Diagonal((scale, scale, scale, 1)) @ Matrix.Translation(-Vector(center))
        target = collection(name)
        for side in (-1, 1):
            position = Matrix.Translation((side * .077, -.057, .005)) @ Matrix.Diagonal((side, 1, 1, 1))
            for obj in meshes:
                copy = obj.copy()
                copy.parent = None
                copy.matrix_world = position @ normalized @ obj.matrix_world
                target.objects.link(copy)
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        target.hide_render = True
        output[name] = target
    return output


def studio():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 10
    scene.render.resolution_x = 440
    scene.render.resolution_y = 624
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 91
    scene.world = bpy.data.worlds.new('Giấy kem')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value = .35
    scene.view_settings.view_transform = 'AgX'
    for name, position, size, energy in (
        ('Cửa sổ', (-2, -3, 3.7), 4.0, 340), ('Tản sáng', (2.6, -2, 2.7), 3.0, 150),
        ('Viền', (0, 2.5, 2.8), 3.0, 220),
    ):
        data = bpy.data.lights.new(name, 'AREA')
        data.energy, data.size = energy, size
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (Vector((0, 0, .9)) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    data = bpy.data.cameras.new('Góc nhìn')
    data.type = 'ORTHO'
    data.ortho_scale = 1.94
    scene.camera = bpy.data.objects.new('Góc nhìn', data)
    scene.collection.objects.link(scene.camera)
    return scene


def bake(args):
    scene = studio()
    surfaces = {
        'skin': material('Gỗ sáng', 'b78364'), 'hair': material('Tóc', '34251f'),
        'linen': material('Linen kem', 'ead3ad'), 'stitch': material('Chỉ linen', 'bc9c75'),
        'denim': material('Denim', '3e5363'), 'denim-edge': material('Mép denim', '587587'),
        'cocoa': material('Nâu cacao', '693d32'), 'black': material('Đen', '383236'),
        'silk': material('Lụa cát', 'c9956d', .34), 'indigo': material('Chàm', '4d5963'),
        'leather': material('Da nâu', '8f4b31', .37), 'gold': material('Đồng', 'e3ad58', .28, .6),
        'ivory': material('Ngà', 'f2e1bb', .3),
    }
    shoe_layers = import_shoes(args.source, ('wabi',) if args.preview else SHOES)
    for body in ('dang-thon', 'dang-day-dan') if not args.preview else ('dang-thon',):
        layers = make_wardrobe(body == 'dang-day-dan', surfaces, not args.preview)
        layers.update(shoe_layers)
        body_collection = layers['body']
        body_layer = bpy.context.view_layer.layer_collection.children[body_collection.name]
        destination = args.output / body
        destination.mkdir(parents=True, exist_ok=True)
        for name, selected in layers.items():
            for layer in layers.values():
                layer.hide_render = layer not in (selected, body_collection)
            body_layer.holdout = name != 'body'
            for angle in ((-45, 0, 45) if args.preview else ANGLES):
                frame = destination / f'{name}-{angle + 90:03}.webp'
                if frame.exists():
                    continue
                radians = math.radians(angle)
                scene.camera.location = (3.9 * math.sin(radians), -3.9 * math.cos(radians), 1.00)
                scene.camera.rotation_euler = (Vector((0, 0, .88)) - scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
                scene.render.filepath = str(frame)
                bpy.ops.render.render(write_still=True)
        for name, layer in layers.items():
            layer.hide_render = True
            if name not in shoe_layers:
                for obj in tuple(layer.objects):
                    bpy.data.objects.remove(obj, do_unlink=True)
                bpy.data.collections.remove(layer)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', required=True, type=Path, help='Gót Mộc dist/assets/showcase directory')
    parser.add_argument('--output', required=True, type=Path, help='Destination for rendered WebP files')
    parser.add_argument('--preview', action='store_true')
    bake(parser.parse_args(sys.argv[sys.argv.index('--') + 1:]))
