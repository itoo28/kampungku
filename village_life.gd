extends Node2D
class_name VillageLife

## Sistem Kehidupan Desa Nusantara ("Kampungku Hidup"):
## - Menggerakkan warga kampung chibi berpatroli santai di jalanan, alun-alun, & pasar desa
##   lengkap dengan balon sapaan ramah yang peka waktu (pagi/siang/sore/malam) & cuaca (hujan!)
## - Menggerakkan ayam kampung, bebek sawah, & kucing kampung secara organik di pekarangan/kali
## - Menampilkan asap dapur warung/rumah, kilau arus Kali Desa mengalir, & kawanan burung siang hari
## - Ditempatkan di dalam DuniaKampung (y_sort_enabled = true) sehingga otomatis terjeda saat masuk interior
##   dan sangat ringan di Android (tanpa physics body berat).

const NPC_BUBBLE_SCRIPT: GDScript = preload("res://npc_chat_bubble.gd")

const NPC_SPEAKER_COLORS := {
	"pak_rt": Color(0.56, 0.28, 0.06, 1.0),
	"ibu_desa": Color(0.68, 0.20, 0.28, 1.0),
	"pemuda": Color(0.14, 0.44, 0.22, 1.0),
	"bocah": Color(0.12, 0.36, 0.68, 1.0),
}

# Full 4-directional sprite sheets: 5 cols (0=idle, 1..4=walk) x 4 rows (0=down, 1=left, 2=right, 3=up)
const TEX_NPC_SHEET := {
	"pak_rt": preload("res://sprites/npc/warga_pak_rt_sheet.png"),
	"ibu_desa": preload("res://sprites/npc/warga_ibu_desa_sheet.png"),
	"pemuda": preload("res://sprites/npc/warga_pemuda_sheet.png"),
	"bocah": preload("res://sprites/npc/warga_bocah_sheet.png"),
}

const NPC_HFRAMES: int = 5
const NPC_VFRAMES: int = 4
const ROW_DOWN: int = 0
const ROW_LEFT: int = 1
const ROW_RIGHT: int = 2
const ROW_UP: int = 3
const WALK_CYCLE_COLS: Array[int] = [1, 2, 3, 4]

const TEX_ANIMAL := {
	"ayam": [
		preload("res://sprites/hewan/ayam_0.png"),
		preload("res://sprites/hewan/ayam_1.png"),
	],
	"ayam_putih": [
		preload("res://sprites/hewan/ayam_putih_0.png"),
		preload("res://sprites/hewan/ayam_putih_1.png"),
	],
	"bebek": [
		preload("res://sprites/hewan/bebek_0.png"),
		preload("res://sprites/hewan/bebek_1.png"),
	],
	"kucing": [
		preload("res://sprites/hewan/kucing_0.png"),
		preload("res://sprites/hewan/kucing_1.png"),
	],
}

@export var river_y_min: float = 1492.0
@export var river_y_max: float = 1582.0
@export var river_x_min: float = -1380.0
@export var river_x_max: float = 2520.0
@export var npc_greet_radius: float = 122.0

var _dunia: Node2D = null
var _petani: Node2D = null
var _time_weather: TimeWeatherManager = null
var _ladang: Ladang = null
var _sfx: Node = null
var _rng := RandomNumberGenerator.new()

var _npcs: Array[Dictionary] = []
var _animals: Array[Dictionary] = []
var _smoke_sources: Array[Vector2] = []
var _smoke_puffs: Array[Dictionary] = []
var _river_streaks: Array[Dictionary] = []
var _birds: Array[Dictionary] = []
var _pond_ripples: Array[Dictionary] = []
var _time: float = 0.0
var _spawned: bool = false


func _ready() -> void:
	z_index = 18
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_rng.seed = 20261203

	_dunia = get_parent() as Node2D
	if _dunia:
		_petani = _dunia.get_node_or_null("petani") as Node2D
		var root := _dunia.get_parent()
		if root:
			_time_weather = root.get_node_or_null("TimeWeatherManager") as TimeWeatherManager
			_ladang = root.get_node_or_null("Ladang") as Ladang
			_sfx = root.get_node_or_null("SfxManager")

	if not _spawned:
		_spawned = true
		call_deferred("_initialize_living_village")


func _initialize_living_village() -> void:
	if not is_instance_valid(_dunia):
		return
	_spawn_villagers()
	_spawn_animals()
	_init_ambient_details()


func _spawn_villagers() -> void:
	var defs: Array[Dictionary] = [
		{
			"name": "Pak RT Bambang",
			"variant": "pak_rt",
			"tint": Color.WHITE,
			"speed": 48.0,
			"night_spot": Vector2(436.0, 560.0),
			"waypoints": [
				Vector2(576.0, -688.0),
				Vector2(576.0, -196.0),
				Vector2(576.0, 320.0),
				Vector2(456.0, 560.0),
				Vector2(576.0, 320.0),
				Vector2(820.0, -196.0),
				Vector2(576.0, -196.0),
			],
			"lines_day": [
				"Pagi, Mas! Semangat bertani ya!",
				"Kampung kita makin asri dan ramai sekarang.",
				"Jangan lupa mampir ke Balai Desa kalau senggang.",
			],
			"lines_night": [
				"Malam-malam jaga ronda dulu di pos, Mas!",
				"Suasana kampung malam ini aman terkendali.",
			],
		},
		{
			"name": "Bu Dewi",
			"variant": "ibu_desa",
			"tint": Color.WHITE,
			"speed": 46.0,
			"night_spot": Vector2(820.0, 324.0),
			"waypoints": [
				Vector2(180.0, 316.0),
				Vector2(548.0, 316.0),
				Vector2(920.0, 316.0),
				Vector2(1264.0, 316.0),
				Vector2(920.0, 316.0),
				Vector2(280.0, 316.0),
			],
			"lines_day": [
				"Habis belanja sembako di Indo Market nih!",
				"Sayur di Warung Bu Siti masih segar-segar lho.",
				"Betamart di timur lagi banyak promo roti!",
			],
			"lines_night": [
				"Sudah malam, Ibu mau pulang masak dulu ya.",
				"Lampu jalan kampung terang sekali malam ini.",
			],
		},
		{
			"name": "Mas Budi",
			"variant": "pemuda",
			"tint": Color.WHITE,
			"speed": 56.0,
			"night_spot": Vector2(-40.0, 326.0),
			"waypoints": [
				Vector2(-120.0, 322.0),
				Vector2(576.0, 322.0),
				Vector2(576.0, 956.0),
				Vector2(-240.0, 956.0),
				Vector2(576.0, 956.0),
				Vector2(576.0, 1410.0),
				Vector2(576.0, 322.0),
			],
			"lines_day": [
				"Yuk ngopi santai dulu di Warkop, Mas!",
				"Padi di sawah selatan mulai menguning tuh.",
				"Lumbung padi di timur sudah siap panen raya!",
			],
			"lines_night": [
				"Angin malam di sawah dingin banget, brrr!",
				"Habis ngopi hangat, badan jadi segar lagi.",
			],
		},
		{
			"name": "Adik Raka",
			"variant": "bocah",
			"tint": Color.WHITE,
			"speed": 68.0,
			"night_spot": Vector2(1060.0, 332.0),
			"waypoints": [
				Vector2(576.0, 1420.0),
				Vector2(576.0, 1852.0),
				Vector2(980.0, 1852.0),
				Vector2(1728.0, 1852.0),
				Vector2(1728.0, 1020.0),
				Vector2(1728.0, 1852.0),
				Vector2(576.0, 1852.0),
				Vector2(180.0, 1852.0),
			],
			"lines_day": [
				"Kak! Ikan di empang timur besar-besar lho!",
				"Air Kali Desa jernih banget buat main!",
				"Hore! Jembatan kayunya seru buat lari-larian!",
			],
			"lines_night": [
				"Wah, banyak kunang-kunang di pinggir kali!",
				"Sebentar lagi aku pulang sebelum dicari Ibu!",
			],
		},
		{
			"name": "Pak Slamet",
			"variant": "pak_rt",
			"tint": Color(0.95, 0.96, 1.0, 1.0),
			"speed": 44.0,
			"night_spot": Vector2(-576.0, 316.0),
			"waypoints": [
				Vector2(-880.0, 316.0),
				Vector2(-576.0, 316.0),
				Vector2(-576.0, -196.0),
				Vector2(-240.0, -196.0),
				Vector2(-576.0, -196.0),
				Vector2(-576.0, 956.0),
				Vector2(-576.0, 316.0),
			],
			"lines_day": [
				"Air sumur dekat Musholla sejuk sekali, Mas.",
				"Pagi-pagi dengar ayam berkokok bikin tenang.",
				"Pohon pisang di barat sudah mulai berbuah!",
			],
			"lines_night": [
				"Habis dari Musholla, malam ini adem ya Mas.",
				"Hati-hati di jalan, jangan sampai kesandung.",
			],
		},
		{
			"name": "Bu Sari",
			"variant": "ibu_desa",
			"tint": Color(1.0, 0.94, 0.92, 1.0),
			"speed": 45.0,
			"night_spot": Vector2(1728.0, 316.0),
			"waypoints": [
				Vector2(1728.0, 316.0),
				Vector2(2048.0, 316.0),
				Vector2(1728.0, 316.0),
				Vector2(1728.0, -196.0),
				Vector2(1420.0, -196.0),
				Vector2(1728.0, -196.0),
				Vector2(1728.0, 780.0),
			],
			"lines_day": [
				"Dusun timur sekarang teduh dengan rumpun bambu!",
				"Sudah lihat empang ikan dekat saung timur?",
				"Jemuran cepat kering kalau matahari cerah begini.",
			],
			"lines_night": [
				"Suasana kampung timur tenang sekali malam ini.",
				"Selamat malam, Mas petani!",
			],
		},
	]

	for i in range(defs.size()):
		var d: Dictionary = defs[i]
		var wps: Array = d["waypoints"]
		var start_pos: Vector2 = wps[0]

		var holder := Node2D.new()
		holder.name = "WargaNPC_%d" % i
		holder.position = start_pos

		var spr := Sprite2D.new()
		spr.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		spr.texture = TEX_NPC_SHEET[d["variant"]]
		spr.hframes = NPC_HFRAMES
		spr.vframes = NPC_VFRAMES
		spr.frame_coords = Vector2i(0, ROW_DOWN)
		spr.offset = Vector2(0.0, -56.0)
		spr.modulate = d["tint"]
		holder.add_child(spr)

		var bubble_node := _create_speech_bubble(holder, String(d["variant"]))
		_dunia.add_child(holder)

		var init_dir: Vector2 = (wps[1 % wps.size()] as Vector2) - start_pos
		_npcs.append({
			"node": holder,
			"sprite": spr,
			"name": d["name"],
			"waypoints": wps,
			"wp_idx": 1 % wps.size(),
			"speed": float(d["speed"]),
			"night_spot": d["night_spot"],
			"pause_timer": _rng.randf_range(0.3, 1.4),
			"anim_timer": _rng.randf_range(0.0, 0.2),
			"walk_step": 0,
			"facing_row": _dir_to_row(init_dir),
			"lines_day": d["lines_day"],
			"lines_night": d["lines_night"],
			"line_idx": i,
			"bubble": bubble_node,
			"greet_cooldown": 0.0,
		})


func _create_speech_bubble(parent_node: Node2D, variant: String) -> Node2D:
	var bubble: Node2D = NPC_BUBBLE_SCRIPT.new() as Node2D
	bubble.name = "ChatBubble"
	parent_node.add_child(bubble)
	if bubble.has_method("set_anchor_offset"):
		bubble.call("set_anchor_offset", Vector2(0.0, -108.0))
	var spk_col: Color = NPC_SPEAKER_COLORS.get(variant, Color(0.56, 0.28, 0.06, 1.0))
	if bubble.has_method("configure_style"):
		bubble.call("configure_style", Color(0.36, 0.22, 0.12, 1.0), spk_col, Color(0.18, 0.11, 0.07, 1.0), 210.0, 0.0)
	return bubble


func _spawn_animals() -> void:
	# Roaming rural village animals around coops, yards, sawah, empang, & warungs!
	var defs: Array[Dictionary] = [
		# Chickens around West Kandang Ayam
		{ "kind": "ayam",       "home": Vector2(-890.0, 990.0),  "radius": 95.0, "speed": 26.0 },
		{ "kind": "ayam_putih", "home": Vector2(-810.0, 1020.0), "radius": 90.0, "speed": 24.0 },
		{ "kind": "ayam",       "home": Vector2(-990.0, 1045.0), "radius": 80.0, "speed": 25.0 },
		# Chickens around South Kandang Ayam (Seberang Sungai)
		{ "kind": "ayam_putih", "home": Vector2(1380.0, 1810.0), "radius": 95.0, "speed": 25.0 },
		{ "kind": "ayam",       "home": Vector2(1290.0, 1825.0), "radius": 85.0, "speed": 24.0 },
		# Free-range village chickens near Rumah MC & Balai Desa
		{ "kind": "ayam",       "home": Vector2(780.0, 560.0),   "radius": 70.0, "speed": 23.0 },
		{ "kind": "ayam_putih", "home": Vector2(360.0, -720.0),  "radius": 85.0, "speed": 24.0 },
		# Javanese paddy ducks near Sawah, Empang Ikan, & Kali Desa
		{ "kind": "bebek",      "home": Vector2(390.0, 1140.0),  "radius": 75.0, "speed": 22.0 },
		{ "kind": "bebek",      "home": Vector2(1910.0, 620.0),  "radius": 72.0, "speed": 22.0 },
		{ "kind": "bebek",      "home": Vector2(840.0, 1438.0),  "radius": 110.0, "speed": 23.0 },
		{ "kind": "bebek",      "home": Vector2(280.0, 1656.0),  "radius": 100.0, "speed": 22.0 },
		# Cozy village ginger cats lounging near Warungs & Rumahku
		{ "kind": "kucing",     "home": Vector2(1020.0, 268.0),  "radius": 68.0, "speed": 30.0 },
		{ "kind": "kucing",     "home": Vector2(888.0, 620.0),   "radius": 62.0, "speed": 28.0 },
		{ "kind": "kucing",     "home": Vector2(-12.0, 590.0),   "radius": 72.0, "speed": 30.0 },
	]

	for i in range(defs.size()):
		var d: Dictionary = defs[i]
		var home: Vector2 = d["home"]
		var frames: Array = TEX_ANIMAL[d["kind"]]

		var holder := Node2D.new()
		holder.name = "Hewan_%s_%d" % [d["kind"], i]
		holder.position = home + Vector2(_rng.randf_range(-24.0, 24.0), _rng.randf_range(-16.0, 16.0))

		var spr := Sprite2D.new()
		spr.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		spr.texture = frames[0]
		spr.offset = Vector2(0.0, -20.0)
		holder.add_child(spr)
		_dunia.add_child(holder)

		_animals.append({
			"node": holder,
			"sprite": spr,
			"frames": frames,
			"kind": d["kind"],
			"home": home,
			"radius": float(d["radius"]),
			"speed": float(d["speed"]),
			"target": holder.position,
			"wait_timer": _rng.randf_range(0.5, 3.0),
			"anim_timer": _rng.randf_range(0.0, 0.5),
			"frame_idx": 0,
			"pecking": false,
		})


func _init_ambient_details() -> void:
	# 1. Chimney / cooking smoke sources above rural warungs & kitchens
	_smoke_sources.clear()
	for name_and_off in [
		["WarungBakso", Vector2(-38.0, -172.0)],
		["WarungBuSiti", Vector2(44.0, -184.0)],
		["Warkop", Vector2(36.0, -176.0)],
		["WarkopUtara", Vector2(36.0, -176.0)],
		["RumahDesa1", Vector2(58.0, -206.0)],
	]:
		var node := _dunia.get_node_or_null(String(name_and_off[0])) as Node2D
		if node:
			_smoke_sources.append(node.position + (name_and_off[1] as Vector2))

	_smoke_puffs.clear()
	for src in _smoke_sources:
		for k in range(4):
			_smoke_puffs.append({
				"origin": src,
				"age": float(k) * 0.85,
				"max_age": 3.4,
				"drift": _rng.randf_range(8.0, 16.0),
				"phase": _rng.randf_range(0.0, TAU),
			})

	# 2. Gentle flowing river sparkles & current streaks along Kali Desa!
	_river_streaks.clear()
	for i in range(44):
		_river_streaks.append({
			"pos": Vector2(
				_rng.randf_range(river_x_min, river_x_max),
				_rng.randf_range(river_y_min, river_y_max)
			),
			"speed": _rng.randf_range(26.0, 48.0),
			"len": _rng.randf_range(12.0, 26.0),
			"phase": _rng.randf_range(0.0, TAU),
		})

	# 3. Occasional koi ripple rings in Empang Ikan (2048, 540)
	_pond_ripples.clear()
	for i in range(4):
		_pond_ripples.append({
			"pos": Vector2(2048.0 + _rng.randf_range(-72.0, 72.0), 540.0 + _rng.randf_range(-44.0, 44.0)),
			"age": float(i) * 0.7,
			"max_age": 2.6,
		})

	# 4. Distant serene bird flock gliding across daytime village sky
	_birds.clear()
	for i in range(5):
		_birds.append({
			"pos": Vector2(-900.0 + float(i) * 44.0, -320.0 + float(i % 3) * 38.0),
			"speed": Vector2(_rng.randf_range(42.0, 56.0), _rng.randf_range(-4.0, 6.0)),
			"phase": _rng.randf_range(0.0, TAU),
		})


func _process(delta: float) -> void:
	_time += delta
	var is_night := _time_weather != null and _time_weather.is_night()
	var is_rain := _time_weather != null and _time_weather.is_raining()

	_update_villagers(delta, is_night, is_rain)
	_update_animals(delta, is_rain)
	_update_ambient_fx(delta)
	queue_redraw()


func _dir_to_row(dir: Vector2) -> int:
	if dir.length_squared() < 0.001:
		return ROW_DOWN
	if absf(dir.x) >= absf(dir.y):
		return ROW_RIGHT if dir.x >= 0.0 else ROW_LEFT
	return ROW_DOWN if dir.y >= 0.0 else ROW_UP


func _update_villagers(delta: float, is_night: bool, is_rain: bool) -> void:
	var player_pos := _petani.position if is_instance_valid(_petani) else Vector2(99999.0, 99999.0)

	for npc in _npcs:
		var node: Node2D = npc["node"]
		var spr: Sprite2D = npc["sprite"]
		if not is_instance_valid(node) or not is_instance_valid(spr):
			continue

		if float(npc["greet_cooldown"]) > 0.0:
			npc["greet_cooldown"] = maxf(0.0, float(npc["greet_cooldown"]) - delta)

		var bubble_node: Node2D = npc.get("bubble", null)
		var is_speaking := is_instance_valid(bubble_node) and bubble_node.has_method("is_bubble_visible") and bool(bubble_node.call("is_bubble_visible"))

		# Proximity friendly greeting when player passes close — NPC turns to face player!
		var to_player := player_pos - node.position
		var dist_player := to_player.length()
		if dist_player <= npc_greet_radius and float(npc["greet_cooldown"]) <= 0.0:
			npc["facing_row"] = _dir_to_row(to_player)
			_trigger_npc_greeting(npc, is_night, is_rain)

		var target: Vector2
		if is_night:
			target = npc["night_spot"]
		else:
			var wps: Array = npc["waypoints"]
			target = wps[int(npc["wp_idx"])]

		var to_target := target - node.position
		var dist := to_target.length()
		var paused := float(npc["pause_timer"]) > 0.0

		if paused:
			npc["pause_timer"] = float(npc["pause_timer"]) - delta
			# While actively greeting, keep facing the player warmly!
			if is_speaking and dist_player <= npc_greet_radius * 1.4:
				npc["facing_row"] = _dir_to_row(to_player)
			spr.flip_h = false
			spr.frame_coords = Vector2i(0, int(npc["facing_row"]))
			var breath := 1.0 + sin(_time * 3.4 + float(npc["line_idx"])) * 0.014
			spr.scale = Vector2(breath, 2.0 - breath)
		elif dist <= 8.0:
			if not is_night:
				var wps: Array = npc["waypoints"]
				npc["wp_idx"] = (int(npc["wp_idx"]) + 1) % wps.size()
				npc["pause_timer"] = _rng.randf_range(1.4, 3.2)
			else:
				npc["pause_timer"] = 2.0
				npc["facing_row"] = ROW_DOWN
			spr.flip_h = false
			spr.frame_coords = Vector2i(0, int(npc["facing_row"]))
			spr.scale = Vector2.ONE
		else:
			var move_spd := float(npc["speed"]) * (1.2 if is_rain else 1.0)
			var step := to_target.normalized() * minf(move_spd * delta, dist)
			var next_pos: Vector2 = _resolve_farm_safe_position(node.position, node.position + step, 26.0)
			var actual_step: Vector2 = next_pos - node.position
			node.position = next_pos
			var move_dir: Vector2 = actual_step if actual_step.length_squared() > 0.01 else to_target
			var row := _dir_to_row(move_dir)
			npc["facing_row"] = row
			npc["anim_timer"] = float(npc["anim_timer"]) + delta
			if float(npc["anim_timer"]) >= 0.14:
				npc["anim_timer"] = 0.0
				npc["walk_step"] = (int(npc["walk_step"]) + 1) % WALK_CYCLE_COLS.size()
			var col: int = WALK_CYCLE_COLS[int(npc["walk_step"])]
			spr.flip_h = false
			spr.frame_coords = Vector2i(col, row)
			spr.scale = Vector2.ONE


func _get_protected_farm_world_rects(pad: float = 24.0) -> Array[Rect2]:
	var rects: Array[Rect2] = []
	if _ladang:
		for z in _ladang.farmable_zones:
			rects.append(Rect2(
				Vector2(float(z.position.x) * 64.0 - pad, float(z.position.y) * 64.0 - pad),
				Vector2(float(z.size.x) * 64.0 + pad * 2.0, float(z.size.y) * 64.0 + pad * 2.0)
			))
	for p_def in Ladang.EXTRA_PLOT_DEFS:
		var z: Rect2i = p_def["rect"]
		rects.append(Rect2(
			Vector2(float(z.position.x) * 64.0 - pad, float(z.position.y) * 64.0 - pad),
			Vector2(float(z.size.x) * 64.0 + pad * 2.0, float(z.size.y) * 64.0 + pad * 2.0)
		))
	return rects


func _is_pos_in_farm(pos: Vector2, rects: Array[Rect2]) -> bool:
	for r in rects:
		if r.has_point(pos):
			return true
	return false


func _resolve_farm_safe_position(from_pos: Vector2, desired_pos: Vector2, pad: float = 26.0) -> Vector2:
	var rects := _get_protected_farm_world_rects(pad)
	if not _is_pos_in_farm(desired_pos, rects):
		return desired_pos

	# Coba meluncur menyusuri pinggir luar lahan (sumbu X saja atau Y saja)
	var try_x := Vector2(desired_pos.x, from_pos.y)
	if not _is_pos_in_farm(try_x, rects):
		return try_x
	var try_y := Vector2(from_pos.x, desired_pos.y)
	if not _is_pos_in_farm(try_y, rects):
		return try_y

	# Jika terlanjur berada di dalam area lahan (mis. baru saja diperluas), dorong keluar ke tepi terdekat
	for r in rects:
		if r.has_point(desired_pos):
			var dl := absf(desired_pos.x - r.position.x)
			var dr := absf(r.end.x - desired_pos.x)
			var dt := absf(desired_pos.y - r.position.y)
			var db := absf(r.end.y - desired_pos.y)
			var m := minf(minf(dl, dr), minf(dt, db))
			if m == dl:
				return Vector2(r.position.x - 2.0, desired_pos.y)
			elif m == dr:
				return Vector2(r.end.x + 2.0, desired_pos.y)
			elif m == dt:
				return Vector2(desired_pos.x, r.position.y - 2.0)
			else:
				return Vector2(desired_pos.x, r.end.y + 2.0)
	return from_pos


func _trigger_npc_greeting(npc: Dictionary, is_night: bool, is_rain: bool) -> void:
	var msg := ""
	if is_rain:
		var rain_lines: Array[String] = [
			"Hujan turun! Ladang jadi otomatis tersiram ya.",
			"Hati-hati licin, Mas! Berteduh dulu yuk.",
			"Enak nih hujan-hujan minum teh hangat!",
		]
		msg = rain_lines[int(npc["line_idx"]) % rain_lines.size()]
	elif is_night:
		var nl: Array = npc["lines_night"]
		msg = String(nl[int(npc["line_idx"]) % nl.size()])
	else:
		var dl: Array = npc["lines_day"]
		msg = String(dl[int(npc["line_idx"]) % dl.size()])

	npc["line_idx"] = int(npc["line_idx"]) + 1
	npc["greet_cooldown"] = 11.0
	npc["pause_timer"] = maxf(float(npc["pause_timer"]), 1.8)

	# Cegah tumpang tindih bubble jika ada warga lain berbicara sangat dekat
	var my_node: Node2D = npc["node"]
	for other in _npcs:
		if other == npc:
			continue
		var other_node: Node2D = other.get("node", null)
		var other_bubble: Node2D = other.get("bubble", null)
		if is_instance_valid(my_node) and is_instance_valid(other_node) and is_instance_valid(other_bubble):
			if my_node.position.distance_to(other_node.position) < 280.0 and other_bubble.has_method("is_bubble_visible") and bool(other_bubble.call("is_bubble_visible")):
				other_bubble.call("hide_immediately")

	var bubble: Node2D = npc.get("bubble", null)
	if is_instance_valid(bubble) and bubble.has_method("show_message"):
		bubble.call("show_message", String(npc["name"]), msg, 3.8)
		if _sfx and _sfx.has_method("play"):
			_sfx.call("play", "npc_greet", -5.5, 0.10)


func _update_animals(delta: float, is_rain: bool) -> void:
	for a in _animals:
		var node: Node2D = a["node"]
		var spr: Sprite2D = a["sprite"]
		if not is_instance_valid(node) or not is_instance_valid(spr):
			continue

		var wait_t := float(a["wait_timer"])
		if wait_t > 0.0:
			a["wait_timer"] = wait_t - delta
			# Occasional cute pecking/head-bobbing animation while idle!
			if bool(a["pecking"]):
				a["anim_timer"] = float(a["anim_timer"]) + delta
				if float(a["anim_timer"]) >= 0.30:
					a["anim_timer"] = 0.0
					a["frame_idx"] = 1 - int(a["frame_idx"])
					spr.texture = (a["frames"] as Array)[int(a["frame_idx"])]
			else:
				spr.texture = (a["frames"] as Array)[0]

			if float(a["wait_timer"]) <= 0.0:
				var home: Vector2 = a["home"]
				var rad: float = float(a["radius"]) * (0.45 if is_rain else 1.0)
				var ang := _rng.randf_range(0.0, TAU)
				var dist := _rng.randf_range(14.0, rad)
				a["target"] = home + Vector2(cos(ang) * dist, sin(ang) * dist * 0.65)
				a["pecking"] = false
		else:
			var target: Vector2 = a["target"]
			var diff := target - node.position
			var d := diff.length()
			if d <= 5.0:
				a["wait_timer"] = _rng.randf_range(1.4, 4.2)
				a["pecking"] = _rng.randf() < 0.55
				spr.texture = (a["frames"] as Array)[0]
			else:
				var step := diff.normalized() * minf(float(a["speed"]) * delta, d)
				node.position = _resolve_farm_safe_position(node.position, node.position + step, 18.0)
				if absf(diff.x) > 2.0:
					spr.flip_h = diff.x < 0.0
				a["anim_timer"] = float(a["anim_timer"]) + delta
				if float(a["anim_timer"]) >= 0.22:
					a["anim_timer"] = 0.0
					a["frame_idx"] = 1 - int(a["frame_idx"])
					spr.texture = (a["frames"] as Array)[int(a["frame_idx"])]


func _update_ambient_fx(delta: float) -> void:
	for sp in _smoke_puffs:
		var age := float(sp["age"]) + delta
		if age >= float(sp["max_age"]):
			age -= float(sp["max_age"])
		sp["age"] = age

	for rs in _river_streaks:
		var pos: Vector2 = rs["pos"]
		pos.x -= float(rs["speed"]) * delta
		if pos.x < river_x_min:
			pos.x = river_x_max
			pos.y = _rng.randf_range(river_y_min, river_y_max)
		rs["pos"] = pos

	for pr in _pond_ripples:
		var age := float(pr["age"]) + delta
		if age >= float(pr["max_age"]):
			age = 0.0
			pr["pos"] = Vector2(2048.0 + _rng.randf_range(-72.0, 72.0), 540.0 + _rng.randf_range(-44.0, 44.0))
		pr["age"] = age

	for b in _birds:
		var pos: Vector2 = b["pos"]
		pos += (b["speed"] as Vector2) * delta
		if pos.x > 2700.0:
			pos.x = -1500.0
			pos.y = _rng.randf_range(-780.0, 1450.0)
		b["pos"] = pos


func _draw() -> void:
	var is_night := _time_weather != null and _time_weather.is_night()
	var is_rain := _time_weather != null and _time_weather.is_raining()

	# 1. Flowing Kali Desa River Sparkles & Gentle Current Foam!
	var sparkle_alpha := 0.20 if is_night else 0.42
	for rs in _river_streaks:
		var p: Vector2 = (rs["pos"] as Vector2).snapped(Vector2(2.0, 2.0))
		var l: float = rs["len"]
		var ph: float = rs["phase"]
		var pulse := 0.55 + 0.45 * sin(_time * 2.4 + ph)
		draw_rect(Rect2(p, Vector2(l, 2.0)), Color(0.84, 0.90, 0.86, sparkle_alpha * pulse))

	# 2. Gentle Expanding Fish Ripples in Empang Ikan
	for pr in _pond_ripples:
		var u: float = clampf(float(pr["age"]) / maxf(0.01, float(pr["max_age"])), 0.0, 1.0)
		var pos: Vector2 = (pr["pos"] as Vector2).snapped(Vector2(2.0, 2.0))
		var rx := 4.0 + u * 16.0
		var ry := 2.0 + u * 9.0
		var a := (1.0 - u) * (0.20 if is_night else 0.42)
		draw_rect(Rect2(pos - Vector2(rx * 0.5, ry * 0.5), Vector2(rx, ry)), Color(0.84, 0.91, 0.87, a), false, 2.0)

	# 3. Cozy Cooking Smoke Wisps Gently Rising Above Warungs & Kitchens
	var smoke_base_a := 0.14 if is_rain else (0.18 if is_night else 0.24)
	for sp in _smoke_puffs:
		var u: float = clampf(float(sp["age"]) / maxf(0.01, float(sp["max_age"])), 0.0, 1.0)
		var origin: Vector2 = sp["origin"]
		var ph: float = sp["phase"]
		var px := origin.x + sin(_time * 1.4 + ph) * 6.0 + u * float(sp["drift"])
		var py := origin.y - u * 54.0
		var sz := roundf((6.0 + u * 10.0) * 0.5) * 2.0
		var fade := sin(u * PI) * smoke_base_a
		draw_rect(Rect2(Vector2(px, py).snapped(Vector2(2.0, 2.0)), Vector2(sz, sz * 0.7)), Color(0.95, 0.92, 0.86, fade))

	# 4. Distant Village Bird Flock Silhouettes Gliding Across Daytime Sky
	if not is_night and not is_rain:
		var bird_col := Color(0.18, 0.16, 0.14, 0.48)
		for b in _birds:
			var p: Vector2 = (b["pos"] as Vector2).snapped(Vector2(2.0, 2.0))
			var flap := sin(_time * 7.5 + float(b["phase"])) > 0.0
			if flap:
				draw_rect(Rect2(p + Vector2(-6.0, -2.0), Vector2(4.0, 2.0)), bird_col)
				draw_rect(Rect2(p + Vector2(-2.0, 0.0), Vector2(4.0, 2.0)), bird_col)
				draw_rect(Rect2(p + Vector2(2.0, -2.0), Vector2(4.0, 2.0)), bird_col)
			else:
				draw_rect(Rect2(p + Vector2(-6.0, 2.0), Vector2(4.0, 2.0)), bird_col)
				draw_rect(Rect2(p + Vector2(-2.0, 0.0), Vector2(4.0, 2.0)), bird_col)
				draw_rect(Rect2(p + Vector2(2.0, 2.0), Vector2(4.0, 2.0)), bird_col)
