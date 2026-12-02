extends Node2D
class_name VillageAtmosphere

## Atmosfer dinamis pedesaan Indonesia (terhubung langsung ke TimeWeatherManager):
## - Transisi rona cahaya 24 jam halus (Subuh, Pagi, Siang, Sore, Senja, Malam)
## - Efek cuaca lengkap: berkas matahari, bayangan awan, hujan pixel + riak air tanah, kilat petir
## - Efek malam kampung: cahaya hangat lampu jalan & kunang-kunang di sekitar sawah
## - Ringan tanpa shader berat (optimal 60 FPS di Android) & otomatis jeda saat masuk interior.

@export var warm_tint: Color = Color(0.99, 0.955, 0.895, 1.0)
@export var world_bounds: Rect2 = Rect2(-520.0, -480.0, 2240.0, 2060.0)
@export var mote_count: int = 28
@export var leaf_count: int = 10
@export var butterfly_count: int = 6
@export var firefly_count: int = 18
@export var max_rain_drops: int = 140
@export var splash_count: int = 26

var _time_weather: TimeWeatherManager = null
var _dunia: CanvasItem = null
var _ground: CanvasItem = null
var _ladang: CanvasItem = null
var _petani: Node2D = null

var _lamp_positions: Array[Vector2] = []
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

	_dunia = get_parent() as CanvasItem
	if _dunia:
		var root := _dunia.get_parent()
		if root:
			_ground = root.get_node_or_null("GroundLayer") as CanvasItem
			_ladang = root.get_node_or_null("Ladang") as CanvasItem
			_time_weather = root.get_node_or_null("TimeWeatherManager") as TimeWeatherManager
		_petani = _dunia.get_node_or_null("petani") as Node2D
		_collect_night_light_anchors()

	_init_particles()
	_apply_current_tint()


func _collect_night_light_anchors() -> void:
	_lamp_positions.clear()
	if not _dunia:
		return
	for child in _dunia.get_children():
		if child is Node2D:
			var n: String = child.name
			if n.begins_with("Lampu"):
				# Titik bohlam lampu jalan berada di bagian atas tiang
				_lamp_positions.append(child.position + Vector2(0.0, -112.0))
			elif n == "Indomaret" or n == "Alfamart":
				_lamp_positions.append(child.position + Vector2(0.0, -48.0))
			elif n == "RumahDesa1":
				# Lampu teras di atas pintu merah Rumah MC
				_lamp_positions.append(child.position + Vector2(-56.0, -124.0))


func _apply_current_tint() -> void:
	var tint := _time_weather.get_ambient_tint() if _time_weather else warm_tint
	if _dunia:
		_dunia.modulate = tint
	if _ground:
		_ground.modulate = tint
	if _ladang:
		_ladang.modulate = tint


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

	# Kunang-kunang kampung yang menyala lembut di malam hari
	_fireflies.clear()
	var ff_zones: Array[Vector2] = [
		Vector2(240.0, 1080.0),
		Vector2(880.0, 940.0),
		Vector2(420.0, 520.0),
		Vector2(820.0, 620.0),
		Vector2(140.0, 440.0),
		Vector2(1100.0, 1180.0),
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

	# Bayangan awan lembut untuk cuaca Berawan & Hujan
	_clouds.clear()
	for i in range(6):
		_clouds.append({
			"pos": Vector2(rng.randf_range(-400.0, 1600.0), rng.randf_range(-320.0, 1300.0)),
			"size": Vector2(rng.randf_range(260.0, 440.0), rng.randf_range(110.0, 180.0)),
			"speed": rng.randf_range(14.0, 26.0),
		})

	# Pool rintik hujan pixel (ditempatkan relatif terhadap posisi kamera/petani agar selalu padat & hemat CPU!)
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
	_apply_current_tint()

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
		for bx in [-180.0, 320.0, 860.0, 1340.0]:
			var sway := sin(_time * 0.25 + bx * 0.01) * 18.0
			var poly := PackedVector2Array([
				Vector2(bx + sway, -520.0),
				Vector2(bx + 150.0 + sway, -520.0),
				Vector2(bx - 210.0 + sway, 1620.0),
				Vector2(bx - 360.0 + sway, 1620.0),
			])
			draw_colored_polygon(poly, warm_gold)

	# 3. Cahaya hangat lampu jalan & teras bangunan saat Senja & Malam!
	if night > 0.06:
		var flicker := 0.94 + sin(_time * 5.2) * 0.06
		for lp in _lamp_positions:
			var p: Vector2 = lp.snapped(Vector2(2.0, 2.0))
			draw_circle(p, 96.0, Color(1.0, 0.82, 0.42, 0.11 * night * flicker))
			draw_circle(p, 52.0, Color(1.0, 0.88, 0.52, 0.18 * night * flicker))
			draw_circle(p, 18.0, Color(1.0, 0.95, 0.72, 0.34 * night * flicker))

	# 4. Debu cahaya / serbuk sari hangat (siang cerah)
	if not is_rain and night < 0.6:
		var mote_vis := 1.0 - night * 1.4
		for m in _motes:
			var pos: Vector2 = m["pos"]
			var ph: float = m["phase"]
			var sz: float = m["size"]
			var a := (0.20 + (0.5 + 0.5 * sin(_time * 1.6 + ph)) * 0.24) * clampf(mote_vis, 0.0, 1.0)
			draw_rect(Rect2(pos.snapped(Vector2(2.0, 2.0)), Vector2(sz, sz)), Color(1.0, 0.95, 0.74, a))

	# 5. Daun kering gugur terbawa angin desa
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

	# 6. Kupu-kupu kampung (hanya saat tidak hujan & masih terang)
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

	# 7. Kunang-kunang (Kunang-Kunang Malam di sekitar sawah & semak!)
	if night > 0.15 and not is_heavy:
		for ff in _fireflies:
			var pos: Vector2 = (ff["pos"] as Vector2).snapped(Vector2(2.0, 2.0))
			var ph: float = ff["phase"]
			var pulse := 0.35 + 0.65 * (0.5 + 0.5 * sin(_time * 3.4 + ph))
			var fa := night * pulse
			draw_rect(Rect2(pos + Vector2(-2.0, -2.0), Vector2(8.0, 8.0)), Color(0.95, 0.96, 0.45, fa * 0.22))
			draw_rect(Rect2(pos, Vector2(4.0, 4.0)), Color(1.0, 0.98, 0.62, fa * 0.92))

	# 8. Hujan Pixel Tropis + Riak Tetesan di Tanah!
	if is_rain:
		var focus := _petani.position if is_instance_valid(_petani) else Vector2(576.0, 336.0)
		var active_drops := max_rain_drops if is_heavy else int(max_rain_drops * 0.55)
		var drop_col := Color(0.76, 0.90, 1.0, 0.58 if is_heavy else 0.46)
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
			var sa := (1.0 - u) * 0.55
			draw_rect(Rect2(spos - Vector2(rw * 0.5, rh * 0.5), Vector2(rw, rh)), Color(0.84, 0.94, 1.0, sa), false, 2.0)
