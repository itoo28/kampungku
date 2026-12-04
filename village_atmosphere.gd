extends Node2D
class_name VillageAtmosphere

## Atmosfer & Pencahayaan Dinamis Kampungku (terhubung langsung ke TimeWeatherManager):
## - Menggunakan CanvasModulate + PointLight2D nyata sehingga saat petang/malam atau gelap (hujan),
##   lampu jalan, lampu teras, minimarket, warung, pos ronda, dan jendela rumah BENAR-BENAR menyala
##   menerangi jalanan, tanah, serta karakter petani yang melintas!
## - Lapisan unshaded additive khusus untuk bohlam menyala, jendela hangat, dan kunang-kunang malam
##   agar tetap berkilau cerah dan tidak ikut meredup oleh gelap malam.
## - Optimal 60 FPS di Android (lampu PointLight2D otomatis dimatikan saat siang cerah).

@export var warm_tint: Color = Color(0.99, 0.955, 0.895, 1.0)
@export var world_bounds: Rect2 = Rect2(-1320.0, -1040.0, 3840.0, 3160.0)
@export var mote_count: int = 44
@export var leaf_count: int = 16
@export var butterfly_count: int = 10
@export var firefly_count: int = 32
@export var max_rain_drops: int = 140
@export var splash_count: int = 26

var _time_weather: TimeWeatherManager = null
var _dunia: Node2D = null
var _petani: Node2D = null

var _canvas_modulate: CanvasModulate = null
var _glow_overlay: Node2D = null
var _light_tex: GradientTexture2D = null

# Daftar lampu nyata (PointLight2D) & dekorasi visual menyala (bohlam/jendela unshaded)
var _point_lights: Array[Dictionary] = []  # { "node": PointLight2D, "base_energy": float, "phase": float, "flicker": float }
var _bulb_glows: Array[Dictionary] = []    # { "pos": Vector2, "radius": float, "color": Color, "phase": float, "kind": String }
var _window_glows: Array[Dictionary] = []  # { "rect": Rect2, "color": Color, "phase": float }

var _motes: Array[Dictionary] = []
var _leaves: Array[Dictionary] = []
var _butterflies: Array[Dictionary] = []
var _fireflies: Array[Dictionary] = []
var _clouds: Array[Dictionary] = []
var _raindrops: Array[Dictionary] = []
var _splashes: Array[Dictionary] = []
var _time: float = 0.0
var _rain_rng := RandomNumberGenerator.new()


func _ready() -> void:
	z_index = 25
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_rain_rng.randomize()

	_dunia = get_parent() as Node2D
	if _dunia:
		var root := _dunia.get_parent()
		if root:
			_time_weather = root.get_node_or_null("TimeWeatherManager") as TimeWeatherManager
		_petani = _dunia.get_node_or_null("petani") as Node2D

	_setup_lighting_system()
	_init_particles()
	_update_lighting_state()


func _setup_lighting_system() -> void:
	# 1. CanvasModulate ditempatkan di bawah VillageAtmosphere (di dalam DuniaKampung)
	#    sehingga saat masuk interior & DuniaKampung dilepas sementara, interior otomatis terang normal!
	_canvas_modulate = CanvasModulate.new()
	_canvas_modulate.name = "VillageCanvasModulate"
	_canvas_modulate.color = warm_tint
	add_child(_canvas_modulate)

	# 2. Tekstur cahaya radial lembut bersama untuk semua PointLight2D (ringan & halus di Android)
	var grad := Gradient.new()
	grad.offsets = PackedFloat32Array([0.0, 0.25, 0.62, 1.0])
	grad.colors = PackedColorArray([
		Color(1.0, 1.0, 1.0, 1.0),
		Color(1.0, 0.96, 0.88, 0.72),
		Color(1.0, 0.88, 0.70, 0.22),
		Color(0.0, 0.0, 0.0, 0.0),
	])
	_light_tex = GradientTexture2D.new()
	_light_tex.gradient = grad
	_light_tex.fill = GradientTexture2D.FILL_RADIAL
	_light_tex.fill_from = Vector2(0.5, 0.5)
	_light_tex.fill_to = Vector2(0.5, 0.0)
	_light_tex.width = 128
	_light_tex.height = 128

	# 3. Lapisan overlay Unshaded + Additive untuk bohlam menyala, jendela hangat, & kunang-kunang!
	_glow_overlay = Node2D.new()
	_glow_overlay.name = "NightGlowOverlay"
	_glow_overlay.z_index = 2
	var glow_mat := CanvasItemMaterial.new()
	glow_mat.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED
	glow_mat.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	_glow_overlay.material = glow_mat
	_glow_overlay.draw.connect(_draw_unshaded_glows)
	add_child(_glow_overlay)

	_collect_and_build_village_lights()


func _add_point_light(world_pos: Vector2, color: Color, base_energy: float, tex_scale: float, phase: float, flicker: float = 0.04) -> void:
	var light := PointLight2D.new()
	light.position = world_pos
	light.texture = _light_tex
	light.texture_scale = tex_scale
	light.color = color
	light.energy = 0.0
	light.blend_mode = Light2D.BLEND_MODE_ADD
	light.enabled = false
	add_child(light)
	_point_lights.append({
		"node": light,
		"base_energy": base_energy,
		"phase": phase,
		"flicker": flicker,
	})


func _collect_and_build_village_lights() -> void:
	_point_lights.clear()
	_bulb_glows.clear()
	_window_glows.clear()
	if not _dunia:
		return

	var warm_amber := Color(1.0, 0.80, 0.42, 1.0)
	var warm_porch := Color(1.0, 0.85, 0.50, 1.0)
	var store_cool_warm := Color(0.95, 0.96, 1.0, 1.0)
	var window_gold := Color(1.0, 0.82, 0.42, 1.0)
	var idx := 0

	for child in _dunia.get_children():
		if not (child is Node2D):
			continue
		var n: String = child.name
		var p: Vector2 = child.position
		var ph := float(idx) * 1.37
		idx += 1

		if n.begins_with("Lampu"):
			# Posisi bohlam lentera kayu exact: (+23, -98) dari origin Lampu*
			# 1 PointLight2D terpusat di (+23, -58) menerangi lentera, tiang, jalan batu, sekaligus petani!
			var bulb := p + Vector2(23.0, -98.0)
			_add_point_light(p + Vector2(23.0, -58.0), warm_amber, 1.45, 3.1, ph, 0.05)
			_bulb_glows.append({ "pos": bulb, "pool": p + Vector2(23.0, -6.0), "radius": 24.0, "color": Color(1.0, 0.92, 0.58), "phase": ph, "kind": "lantern" })

		elif n == "Indomaret" or n == "Alfamart" or n == "Betamart":
			# Cahaya terang minimarket 24 jam (kanopi, etalase kaca, & plang tiang)
			_add_point_light(p + Vector2(0.0, -44.0), store_cool_warm, 1.30, 3.3, ph, 0.015)
			for dx in [-116.0, -58.0, 0.0, 58.0, 116.0]:
				_bulb_glows.append({ "pos": p + Vector2(dx, -130.0), "radius": 14.0, "color": Color(1.0, 0.96, 0.78), "phase": ph, "kind": "spot" })
			_window_glows.append({ "rect": Rect2(p + Vector2(-116.0, -114.0), Vector2(76.0, 60.0)), "color": Color(0.86, 0.94, 1.0), "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(40.0, -114.0), Vector2(76.0, 60.0)), "color": Color(0.86, 0.94, 1.0), "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(-24.0, -116.0), Vector2(48.0, 94.0)), "color": Color(0.95, 0.96, 0.88), "phase": ph })
			var sign_x := -134.0 if n == "Indomaret" else 134.0
			_bulb_glows.append({ "pos": p + Vector2(sign_x, -90.0), "radius": 24.0, "color": Color(1.0, 0.94, 0.80), "phase": ph, "kind": "sign" })

		elif n.begins_with("RumahDesa"):
			# Rumah MC & rumah desa lain: lampu teras hangat di atas pintu + 2 jendela menyala!
			var lamp := p + Vector2(-56.0, -130.0)
			if n == "RumahDesa1":
				_add_point_light(p + Vector2(-30.0, -72.0), warm_porch, 1.25, 2.8, ph, 0.04)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(-56.0, 6.0), "radius": 20.0, "color": Color(1.0, 0.92, 0.56), "phase": ph, "kind": "porch" })
			_window_glows.append({ "rect": Rect2(p + Vector2(15.0, -109.0), Vector2(30.0, 38.0)), "color": window_gold, "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(67.0, -109.0), Vector2(26.0, 38.0)), "color": window_gold, "phase": ph })

		elif n.begins_with("RumahBiru"):
			var lamp := p + Vector2(0.0, -130.0)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(0.0, 4.0), "radius": 22.0, "color": Color(1.0, 0.90, 0.55), "phase": ph, "kind": "porch" })
			_window_glows.append({ "rect": Rect2(p + Vector2(-84.0, -109.0), Vector2(32.0, 38.0)), "color": window_gold, "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(52.0, -109.0), Vector2(32.0, 38.0)), "color": window_gold, "phase": ph })

		elif n.begins_with("RumahHijau"):
			var lamp := p + Vector2(60.0, -130.0)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(60.0, 4.0), "radius": 22.0, "color": Color(1.0, 0.90, 0.55), "phase": ph, "kind": "porch" })
			_window_glows.append({ "rect": Rect2(p + Vector2(-79.0, -107.0), Vector2(30.0, 34.0)), "color": window_gold, "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(-37.0, -107.0), Vector2(30.0, 34.0)), "color": window_gold, "phase": ph })

		elif n.begins_with("RumahJoglo"):
			var lamp := p + Vector2(0.0, -124.0)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(0.0, 6.0), "radius": 24.0, "color": Color(1.0, 0.90, 0.52), "phase": ph, "kind": "porch" })
			_window_glows.append({ "rect": Rect2(p + Vector2(-102.0, -106.0), Vector2(34.0, 40.0)), "color": window_gold, "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(68.0, -106.0), Vector2(34.0, 40.0)), "color": window_gold, "phase": ph })

		elif n == "PosRonda":
			var lamp := p + Vector2(-54.0, -122.0)
			_add_point_light(p + Vector2(-24.0, -68.0), warm_amber, 1.25, 2.7, ph, 0.06)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(-36.0, 0.0), "radius": 20.0, "color": Color(1.0, 0.92, 0.54), "phase": ph, "kind": "lantern" })

		elif n == "WarungBuSiti":
			var lamp := p + Vector2(-40.0, -112.0)
			_add_point_light(p + Vector2(-24.0, -56.0), warm_porch, 1.20, 2.7, ph, 0.04)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(-28.0, 4.0), "radius": 20.0, "color": Color(1.0, 0.92, 0.58), "phase": ph, "kind": "porch" })

		elif n.begins_with("Warkop"):
			var lamp := p + Vector2(-34.0, -112.0)
			if n == "Warkop":
				_add_point_light(p + Vector2(-20.0, -56.0), warm_porch, 1.20, 2.7, ph, 0.04)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(-24.0, 4.0), "radius": 20.0, "color": Color(1.0, 0.92, 0.58), "phase": ph, "kind": "porch" })

		elif n == "WarungBakso":
			var lamp := p + Vector2(62.0, -104.0)
			_bulb_glows.append({ "pos": lamp, "pool": p + Vector2(44.0, 4.0), "radius": 22.0, "color": Color(1.0, 0.92, 0.58), "phase": ph, "kind": "porch" })

		elif n.begins_with("Musholla"):
			# Musholla Kampung: lampu serambi hangat + 2 jendela kerawangan menyala teduh
			_add_point_light(p + Vector2(0.0, -68.0), warm_porch, 1.35, 3.2, ph, 0.03)
			_bulb_glows.append({ "pos": p + Vector2(0.0, -110.0), "pool": p + Vector2(0.0, 4.0), "radius": 22.0, "color": Color(1.0, 0.94, 0.62), "phase": ph, "kind": "porch" })
			_window_glows.append({ "rect": Rect2(p + Vector2(-92.0, -106.0), Vector2(30.0, 38.0)), "color": window_gold, "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(60.0, -106.0), Vector2(30.0, 38.0)), "color": window_gold, "phase": ph })

		elif n.begins_with("BalaiDesa"):
			# Balai Desa / Pendopo: cahaya hangat pendopo & jendela kantor desa
			_add_point_light(p + Vector2(0.0, -72.0), warm_porch, 1.35, 3.4, ph, 0.03)
			_bulb_glows.append({ "pos": p + Vector2(0.0, -124.0), "pool": p + Vector2(0.0, 8.0), "radius": 26.0, "color": Color(1.0, 0.93, 0.60), "phase": ph, "kind": "porch" })
			_window_glows.append({ "rect": Rect2(p + Vector2(-100.0, -106.0), Vector2(44.0, 36.0)), "color": window_gold, "phase": ph })
			_window_glows.append({ "rect": Rect2(p + Vector2(54.0, -106.0), Vector2(44.0, 36.0)), "color": window_gold, "phase": ph })

		elif n.begins_with("GapuraDesa"):
			# Gapura Kampungku: sepasang lentera gerbang hangat menerangi jalan utama
			_add_point_light(p + Vector2(0.0, -64.0), warm_amber, 1.30, 3.0, ph, 0.05)
			_bulb_glows.append({ "pos": p + Vector2(-74.0, -86.0), "pool": p + Vector2(-74.0, 0.0), "radius": 18.0, "color": Color(1.0, 0.90, 0.52), "phase": ph, "kind": "lantern" })
			_bulb_glows.append({ "pos": p + Vector2(74.0, -86.0), "pool": p + Vector2(74.0, 0.0), "radius": 18.0, "color": Color(1.0, 0.90, 0.52), "phase": ph + 1.1, "kind": "lantern" })

		elif n.begins_with("Saung"):
			# Lampu minyak hangat di bawah atap saung sawah / empang / sungai
			_bulb_glows.append({ "pos": p + Vector2(0.0, -110.0), "pool": p + Vector2(0.0, -16.0), "radius": 18.0, "color": Color(1.0, 0.88, 0.48), "phase": ph, "kind": "porch" })


func _update_lighting_state() -> void:
	var tint := _time_weather.get_ambient_tint() if _time_weather else warm_tint
	if _canvas_modulate:
		_canvas_modulate.color = tint

	var lamp_power := _time_weather.get_lamp_intensity() if _time_weather else 0.0
	var lights_on := lamp_power > 0.02

	for entry in _point_lights:
		var light: PointLight2D = entry["node"]
		if not is_instance_valid(light):
			continue
		light.enabled = lights_on
		if lights_on:
			var ph: float = entry["phase"]
			var flick: float = entry["flicker"]
			var shimmer := 1.0 + sin(_time * 4.6 + ph) * flick + sin(_time * 11.3 + ph * 2.1) * (flick * 0.4)
			light.energy = float(entry["base_energy"]) * lamp_power * shimmer


func get_active_light_count() -> int:
	var n := 0
	for entry in _point_lights:
		var light: PointLight2D = entry["node"]
		if is_instance_valid(light) and light.enabled:
			n += 1
	return n


func _init_particles() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 20261202

	_motes.clear()
	for i in range(mote_count):
		_motes.append({
			"pos": Vector2(
				rng.randf_range(world_bounds.position.x, world_bounds.end.x),
				rng.randf_range(world_bounds.position.y, world_bounds.end.y)
			),
			"vel": Vector2(rng.randf_range(6.0, 14.0), rng.randf_range(-5.0, 3.0)),
			"phase": rng.randf_range(0.0, TAU),
			"size": 2.0 if rng.randf() < 0.7 else 4.0,
		})

	_leaves.clear()
	var leaf_colors: Array[Color] = [
		Color(0.54, 0.62, 0.30, 0.85),
		Color(0.68, 0.56, 0.31, 0.85),
		Color(0.58, 0.45, 0.25, 0.85),
	]
	for i in range(leaf_count):
		_leaves.append({
			"pos": Vector2(
				rng.randf_range(world_bounds.position.x, world_bounds.end.x),
				rng.randf_range(world_bounds.position.y, world_bounds.end.y)
			),
			"speed_x": rng.randf_range(12.0, 22.0),
			"speed_y": rng.randf_range(8.0, 15.0),
			"phase": rng.randf_range(0.0, TAU),
			"color": leaf_colors[i % leaf_colors.size()],
		})

	_butterflies.clear()
	var bf_centers: Array[Vector2] = [
		Vector2(260.0, 980.0),
		Vector2(860.0, 910.0),
		Vector2(760.0, 440.0),
		Vector2(180.0, 520.0),
		Vector2(720.0, -240.0),
		Vector2(980.0, 1180.0),
		Vector2(-860.0, 420.0),
		Vector2(2020.0, 560.0),
		Vector2(576.0, -680.0),
		Vector2(920.0, 1740.0),
	]
	var bf_colors: Array[Color] = [
		Color(0.95, 0.90, 0.72, 0.92),
		Color(0.90, 0.80, 0.52, 0.92),
		Color(0.93, 0.87, 0.76, 0.92),
	]
	for i in range(butterfly_count):
		var anchor: Vector2 = bf_centers[i % bf_centers.size()]
		_butterflies.append({
			"anchor": anchor,
			"pos": anchor,
			"radius": rng.randf_range(42.0, 88.0),
			"freq": rng.randf_range(0.35, 0.62),
			"phase": rng.randf_range(0.0, TAU),
			"color": bf_colors[i % bf_colors.size()],
		})

	_fireflies.clear()
	var ff_zones: Array[Vector2] = [
		Vector2(240.0, 1080.0),
		Vector2(880.0, 940.0),
		Vector2(420.0, 520.0),
		Vector2(820.0, 620.0),
		Vector2(-860.0, 960.0),
		Vector2(1380.0, 1180.0),
		Vector2(2040.0, 560.0),
		Vector2(560.0, 1520.0),
		Vector2(1420.0, 1660.0),
		Vector2(576.0, -620.0),
	]
	for i in range(firefly_count):
		var anchor: Vector2 = ff_zones[i % ff_zones.size()] + Vector2(rng.randf_range(-160.0, 160.0), rng.randf_range(-120.0, 120.0))
		_fireflies.append({
			"anchor": anchor,
			"pos": anchor,
			"radius": rng.randf_range(24.0, 56.0),
			"freq": rng.randf_range(0.55, 1.15),
			"phase": rng.randf_range(0.0, TAU),
		})

	_clouds.clear()
	for i in range(9):
		_clouds.append({
			"pos": Vector2(rng.randf_range(-1280.0, 2400.0), rng.randf_range(-920.0, 1960.0)),
			"size": Vector2(rng.randf_range(260.0, 440.0), rng.randf_range(110.0, 180.0)),
			"speed": rng.randf_range(14.0, 26.0),
		})

	_raindrops.clear()
	for i in range(max_rain_drops):
		_raindrops.append({
			"offset": Vector2(rng.randf_range(-680.0, 680.0), rng.randf_range(-420.0, 420.0)),
			"speed": rng.randf_range(520.0, 740.0),
			"len": rng.randf_range(14.0, 24.0),
		})

	_splashes.clear()
	for i in range(splash_count):
		_splashes.append({
			"pos": Vector2(rng.randf_range(-400.0, 1400.0), rng.randf_range(-200.0, 1100.0)),
			"life": rng.randf_range(0.0, 0.45),
			"max_life": rng.randf_range(0.28, 0.48),
		})


func _process(delta: float) -> void:
	_time += delta
	_update_lighting_state()

	var is_rain := _time_weather != null and _time_weather.is_raining()
	var is_heavy := _time_weather != null and _time_weather.current_weather == TimeWeatherManager.WeatherType.HUJAN_DERAS
	var night := _time_weather.get_night_intensity() if _time_weather else 0.0
	var wind_mult := 2.2 if is_heavy else (1.5 if is_rain else 1.0)

	for m in _motes:
		var pos: Vector2 = m["pos"]
		var vel: Vector2 = m["vel"]
		var phase: float = m["phase"]
		pos.x += vel.x * delta
		pos.y += (vel.y + sin(_time * 1.1 + phase) * 4.5) * delta
		m["pos"] = _wrap_point(pos)

	for lf in _leaves:
		var pos: Vector2 = lf["pos"]
		var phase: float = lf["phase"]
		pos.x += (float(lf["speed_x"]) * wind_mult + sin(_time * 1.8 + phase) * 10.0) * delta
		pos.y += (float(lf["speed_y"]) + cos(_time * 2.2 + phase) * 5.0) * delta
		lf["pos"] = _wrap_point(pos)

	if not is_rain and night < 0.7:
		for bf in _butterflies:
			var anchor: Vector2 = bf["anchor"]
			var r: float = bf["radius"]
			var f: float = bf["freq"]
			var ph: float = bf["phase"]
			var t: float = _time * f + ph
			bf["pos"] = anchor + Vector2(cos(t) * r, sin(t * 1.7) * r * 0.55)

	if night > 0.1:
		for ff in _fireflies:
			var anchor: Vector2 = ff["anchor"]
			var r: float = ff["radius"]
			var f: float = ff["freq"]
			var ph: float = ff["phase"]
			var t: float = _time * f + ph
			ff["pos"] = anchor + Vector2(sin(t) * r, cos(t * 1.3) * r * 0.65)

	var is_cloudy := _time_weather != null and _time_weather.current_weather != TimeWeatherManager.WeatherType.CERAH
	if is_cloudy:
		for cl in _clouds:
			var cpos: Vector2 = cl["pos"]
			cpos.x += float(cl["speed"]) * delta
			if cpos.x > world_bounds.end.x + 260.0:
				cpos.x = world_bounds.position.x - 360.0
			cl["pos"] = cpos

	if is_rain:
		var active_drops := max_rain_drops if is_heavy else int(max_rain_drops * 0.55)
		var drift_x := -185.0 if is_heavy else -115.0
		for i in range(active_drops):
			var d: Dictionary = _raindrops[i]
			var off: Vector2 = d["offset"]
			var spd: float = d["speed"] * (1.22 if is_heavy else 1.0)
			off.x += drift_x * delta
			off.y += spd * delta
			if off.y > 440.0 or off.x < -720.0:
				off.y = -440.0 + _rain_rng.randf_range(-40.0, 20.0)
				off.x = _rain_rng.randf_range(-640.0, 760.0)
			d["offset"] = off

		var focus := _petani.position if is_instance_valid(_petani) else Vector2(576.0, 336.0)
		var active_splashes := splash_count if is_heavy else int(splash_count * 0.55)
		for i in range(active_splashes):
			var sp: Dictionary = _splashes[i]
			sp["life"] = float(sp["life"]) + delta
			if float(sp["life"]) >= float(sp["max_life"]):
				sp["life"] = 0.0
				sp["pos"] = focus + Vector2(_rain_rng.randf_range(-520.0, 520.0), _rain_rng.randf_range(-320.0, 320.0))

	queue_redraw()
	if _glow_overlay:
		_glow_overlay.queue_redraw()


func _wrap_point(p: Vector2) -> Vector2:
	if p.x > world_bounds.end.x:
		p.x = world_bounds.position.x
	elif p.x < world_bounds.position.x:
		p.x = world_bounds.end.x
	if p.y > world_bounds.end.y:
		p.y = world_bounds.position.y
	elif p.y < world_bounds.position.y:
		p.y = world_bounds.end.y
	return p


func _draw_unshaded_glows() -> void:
	if not _glow_overlay:
		return
	var lamp_power := _time_weather.get_lamp_intensity() if _time_weather else 0.0
	var night := _time_weather.get_night_intensity() if _time_weather else 0.0
	var is_heavy := _time_weather != null and _time_weather.current_weather == TimeWeatherManager.WeatherType.HUJAN_DERAS

	# 1. Jendela Rumah & Etalase Toko yang menyala hangat (Unshaded Additive — tidak ikut gelap!)
	if lamp_power > 0.02:
		for wg in _window_glows:
			var r: Rect2 = wg["rect"]
			var col: Color = wg["color"]
			var ph: float = wg["phase"]
			var soft_pulse := 0.94 + sin(_time * 2.1 + ph) * 0.06
			var a := lamp_power * soft_pulse
			_glow_overlay.draw_rect(r.grow(6.0), Color(col.r, col.g, col.b, 0.14 * a))
			_glow_overlay.draw_rect(r, Color(col.r, col.g, col.b, 0.36 * a))
			_glow_overlay.draw_rect(r.grow(-4.0), Color(1.0, 0.96, 0.82, 0.22 * a))

		# 2. Bohlam Lampu Jalan, Lampu Teras, Pos Ronda, Warung, & Kanopi Minimarket yang menyala terang!
		for bg in _bulb_glows:
			var p: Vector2 = (bg["pos"] as Vector2).snapped(Vector2(2.0, 2.0))
			var rad: float = bg["radius"]
			var col: Color = bg["color"]
			var ph: float = bg["phase"]
			var kind: String = bg["kind"]
			var shimmer := 0.93 + sin(_time * 4.8 + ph) * 0.07
			var a := lamp_power * shimmer

			# Pendaran hangat pada tanah/teras di bawah lampu
			if bg.has("pool"):
				var pool_pos: Vector2 = (bg["pool"] as Vector2).snapped(Vector2(2.0, 2.0))
				_glow_overlay.draw_circle(pool_pos, rad * 2.5, Color(col.r, col.g * 0.78, col.b * 0.38, 0.14 * a))
				_glow_overlay.draw_circle(pool_pos, rad * 1.4, Color(col.r, col.g * 0.88, col.b * 0.52, 0.16 * a))

			# Halo luar hangat + inti bohlam menyala cerah!
			_glow_overlay.draw_circle(p, rad * 2.1, Color(col.r, col.g * 0.82, col.b * 0.45, 0.16 * a))
			_glow_overlay.draw_circle(p, rad * 1.15, Color(col.r, col.g, col.b, 0.30 * a))
			if kind == "lantern":
				# Inti kaca lentera pixel menyala terang + berkilau putih-emas
				_glow_overlay.draw_rect(Rect2(p + Vector2(-7.0, -9.0), Vector2(14.0, 18.0)), Color(1.0, 0.90, 0.50, 0.58 * a))
				_glow_overlay.draw_rect(Rect2(p + Vector2(-4.0, -6.0), Vector2(8.0, 12.0)), Color(1.0, 0.99, 0.86, 0.85 * a))
			elif kind == "porch":
				_glow_overlay.draw_rect(Rect2(p + Vector2(-5.0, -5.0), Vector2(10.0, 10.0)), Color(1.0, 0.96, 0.72, 0.72 * a))
			elif kind == "spot":
				_glow_overlay.draw_rect(Rect2(p + Vector2(-4.0, -2.0), Vector2(8.0, 6.0)), Color(1.0, 0.98, 0.84, 0.70 * a))
			else: # roadside pole sign glow
				_glow_overlay.draw_rect(Rect2(p + Vector2(-20.0, -20.0), Vector2(40.0, 40.0)), Color(1.0, 0.96, 0.86, 0.34 * a))

	# 3. Kunang-kunang (Kunang-Kunang Malam — unshaded agar berkilau nyata di gelap malam!)
	if night > 0.12 and not is_heavy:
		for ff in _fireflies:
			var pos: Vector2 = (ff["pos"] as Vector2).snapped(Vector2(2.0, 2.0))
			var ph: float = ff["phase"]
			var pulse := 0.30 + 0.70 * (0.5 + 0.5 * sin(_time * 3.4 + ph))
			var fa := night * pulse
			_glow_overlay.draw_circle(pos + Vector2(2.0, 2.0), 10.0, Color(0.95, 0.96, 0.42, fa * 0.24))
			_glow_overlay.draw_rect(Rect2(pos, Vector2(4.0, 4.0)), Color(1.0, 0.99, 0.70, fa * 0.95))


func _draw() -> void:
	var sun_intensity := _time_weather.get_sun_beam_intensity() if _time_weather else 1.0
	var night := _time_weather.get_night_intensity() if _time_weather else 0.0
	var is_rain := _time_weather != null and _time_weather.is_raining()
	var is_heavy := _time_weather != null and _time_weather.current_weather == TimeWeatherManager.WeatherType.HUJAN_DERAS
	var is_cloudy := _time_weather != null and _time_weather.current_weather != TimeWeatherManager.WeatherType.CERAH
	var hour := _time_weather.get_hour_float() if _time_weather else 8.0

	# 1. Bayangan awan lembut berjalan saat Berawan / Hujan
	if is_cloudy and night < 0.85:
		var cl_alpha := (0.09 if is_rain else 0.07) * (1.0 - night * 0.7)
		var cl_col := Color(0.12, 0.16, 0.28, cl_alpha)
		for cl in _clouds:
			var cp: Vector2 = (cl["pos"] as Vector2).snapped(Vector2(4.0, 4.0))
			var cs: Vector2 = cl["size"]
			draw_rect(Rect2(cp, cs), cl_col)
			draw_rect(Rect2(cp + Vector2(28.0, -18.0), cs - Vector2(56.0, -36.0)), Color(0.12, 0.16, 0.28, cl_alpha * 0.65))

	# 2. Berkas cahaya matahari pagi/sore lembut (otomatis hilang saat malam/hujan)
	if sun_intensity > 0.02:
		var beam_alpha := (0.038 + sin(_time * 0.4) * 0.008) * sun_intensity
		var warm_gold := Color(1.0, 0.82, 0.56, beam_alpha) if hour >= 15.0 else Color(1.0, 0.94, 0.76, beam_alpha)
		for bx in [-960.0, -340.0, 280.0, 880.0, 1480.0, 2080.0]:
			var sway := sin(_time * 0.25 + bx * 0.01) * 18.0
			var poly := PackedVector2Array([
				Vector2(bx + sway, -1080.0),
				Vector2(bx + 150.0 + sway, -1080.0),
				Vector2(bx - 240.0 + sway, 2120.0),
				Vector2(bx - 390.0 + sway, 2120.0),
			])
			draw_colored_polygon(poly, warm_gold)

	# 3. Debu cahaya / serbuk sari hangat (siang cerah)
	if not is_rain and night < 0.6:
		var mote_vis := 1.0 - night * 1.4
		for m in _motes:
			var pos: Vector2 = m["pos"]
			var ph: float = m["phase"]
			var sz: float = m["size"]
			var a := (0.20 + (0.5 + 0.5 * sin(_time * 1.6 + ph)) * 0.24) * clampf(mote_vis, 0.0, 1.0)
			draw_rect(Rect2(pos.snapped(Vector2(2.0, 2.0)), Vector2(sz, sz)), Color(1.0, 0.95, 0.74, a))

	# 4. Daun kering gugur terbawa angin desa
	for lf in _leaves:
		var pos: Vector2 = lf["pos"].snapped(Vector2(2.0, 2.0))
		var ph: float = lf["phase"]
		var col: Color = lf["color"]
		var flip := sin(_time * 3.2 + ph) >= 0.0
		if flip:
			draw_rect(Rect2(pos, Vector2(6.0, 2.0)), col)
			draw_rect(Rect2(pos + Vector2(2.0, 2.0), Vector2(4.0, 2.0)), col.darkened(0.18))
		else:
			draw_rect(Rect2(pos + Vector2(2.0, 0.0), Vector2(4.0, 2.0)), col)
			draw_rect(Rect2(pos, Vector2(6.0, 2.0)), col.darkened(0.18))

	# 5. Kupu-kupu kampung (hanya saat tidak hujan & masih terang)
	if not is_rain and night < 0.55:
		for bf in _butterflies:
			var pos: Vector2 = bf["pos"].snapped(Vector2(2.0, 2.0))
			var ph: float = bf["phase"]
			var col: Color = bf["color"]
			var flap := sin(_time * 14.0 + ph) > 0.0
			if flap:
				draw_rect(Rect2(pos + Vector2(-4.0, -2.0), Vector2(4.0, 4.0)), col)
				draw_rect(Rect2(pos + Vector2(2.0, -2.0), Vector2(4.0, 4.0)), col)
				draw_rect(Rect2(pos, Vector2(2.0, 4.0)), Color(0.28, 0.22, 0.16, 0.9))
			else:
				draw_rect(Rect2(pos + Vector2(-2.0, -4.0), Vector2(2.0, 4.0)), col)
				draw_rect(Rect2(pos + Vector2(2.0, -4.0), Vector2(2.0, 4.0)), col)
				draw_rect(Rect2(pos, Vector2(2.0, 4.0)), Color(0.28, 0.22, 0.16, 0.9))

	# 6. Hujan Pixel Tropis + Riak Tetesan di Tanah!
	if is_rain:
		var focus := _petani.position if is_instance_valid(_petani) else Vector2(576.0, 336.0)
		var active_drops := max_rain_drops if is_heavy else int(max_rain_drops * 0.55)
		var drop_col := Color(0.76, 0.90, 1.0, 0.62 if is_heavy else 0.48)
		var dx_ratio := -0.28 if is_heavy else -0.20

		for i in range(active_drops):
			var d: Dictionary = _raindrops[i]
			var p0: Vector2 = (focus + (d["offset"] as Vector2)).snapped(Vector2(2.0, 2.0))
			var l: float = d["len"]
			var p1: Vector2 = (p0 + Vector2(l * dx_ratio, l)).snapped(Vector2(2.0, 2.0))
			draw_line(p0, p1, drop_col, 2.0)

		var active_splashes := splash_count if is_heavy else int(splash_count * 0.55)
		for i in range(active_splashes):
			var sp: Dictionary = _splashes[i]
			var u: float = clampf(float(sp["life"]) / maxf(0.01, float(sp["max_life"])), 0.0, 1.0)
			var spos: Vector2 = (sp["pos"] as Vector2).snapped(Vector2(2.0, 2.0))
			var rw := roundf((4.0 + u * 10.0) * 0.5) * 2.0
			var rh := roundf((2.0 + u * 4.0) * 0.5) * 2.0
			var sa := (1.0 - u) * 0.58
			draw_rect(Rect2(spos - Vector2(rw * 0.5, rh * 0.5), Vector2(rw, rh)), Color(0.84, 0.94, 1.0, sa), false, 2.0)
