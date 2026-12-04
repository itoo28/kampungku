extends TileMapLayer
class_name Ladang

# ID sumber TileSet (berdasarkan ladang_tileset.tres, grid 64x64)
const SOURCE_ID_TILLED: int = 0
const SOURCE_ID_WET_TILLED: int = 1
const ATLAS_COORDS_TILLED: Vector2i = Vector2i(0, 0)
const TILE_SIZE_PX: float = 64.0
const MAX_GROWTH_STAGE: int = 3

# Definisi tanaman lokal Indonesia (waktu tumbuh per tahap dalam detik)
const CROP_DEFS: Dictionary = {
	"padi": {
		"name": "Padi",
		"grow_time": 6.0,
		"harvest_item": "panen_padi",
		"yield_min": 2,
		"yield_max": 3,
		"stages": [
			"res://sprites/tanaman/padi_0.png",
			"res://sprites/tanaman/padi_1.png",
			"res://sprites/tanaman/padi_2.png",
			"res://sprites/tanaman/padi_3.png",
		]
	},
	"cabai": {
		"name": "Cabai Merah",
		"grow_time": 7.0,
		"harvest_item": "panen_cabai",
		"yield_min": 2,
		"yield_max": 4,
		"stages": [
			"res://sprites/tanaman/cabai_0.png",
			"res://sprites/tanaman/cabai_1.png",
			"res://sprites/tanaman/cabai_2.png",
			"res://sprites/tanaman/cabai_3.png",
		]
	},
	"jagung": {
		"name": "Jagung",
		"grow_time": 8.0,
		"harvest_item": "panen_jagung",
		"yield_min": 1,
		"yield_max": 3,
		"stages": [
			"res://sprites/tanaman/jagung_0.png",
			"res://sprites/tanaman/jagung_1.png",
			"res://sprites/tanaman/jagung_2.png",
			"res://sprites/tanaman/jagung_3.png",
		]
	}
}

# Zona khusus yang diizinkan untuk mencangkul/menanam (koordinat petak 64x64).
# Default: col 11..16, row 12..15 -> area dunia X: 704..1088, Y: 768..1024 (6x4 petak)
@export var farmable_zones: Array[Rect2i] = [
	Rect2i(11, 12, 6, 4)
]

# Area jalan batu/jembatan desa untuk SFX langkah & pencegahan cangkul
@export var road_world_rects: Array[Rect2] = [
	Rect2(512.0, -1024.0, 128.0, 3072.0),   # JalanUtamaV, TanggaBatu, & JembatanUtama
	Rect2(-1280.0, 256.0, 3712.0, 128.0),   # JalanUtamaH (diperluas barat-timur)
	Rect2(-1280.0, -256.0, 3712.0, 128.0),  # JalanUtaraH (diperluas barat-timur)
	Rect2(-640.0, -768.0, 2432.0, 128.0),   # JalanBalaiH (Alun-alun Balai Desa utara)
	Rect2(-640.0, -768.0, 128.0, 2816.0),   # JalanBaratV, TanggaBatuBarat, & JembatanBarat
	Rect2(1664.0, -768.0, 128.0, 2816.0),   # JalanTimurV, TanggaBatuTimur, & JembatanTimur
	Rect2(-512.0, 896.0, 1024.0, 128.0),    # JalanKiriSawah (terhubung ke JalanBaratV)
	Rect2(-640.0, 1792.0, 2432.0, 128.0),   # JalanSungaiH (Seberang Kali Desa selatan)
]

# Area terlarang tambahan (tebing, sungai) agar tidak pernah tertimpa cangkul
@export var blocked_world_rects: Array[Rect2] = [
	Rect2(-1280.0, 640.0, 3712.0, 64.0),    # Tebing terasering utara-selatan
	Rect2(-1408.0, 1472.0, 3968.0, 128.0),  # Kali Desa selatan
]

# Dictionary penyimpan data ladang: Vector2i -> Dictionary
# Format: { "state": "tilled", "watered": false, "crop": null, "growth_stage": 0, "growth_timer": 0.0 }
@export var crop_container_node: NodePath = ^"../DuniaKampung"

var ladang_data: Dictionary = {}

var _probe_shape: RectangleShape2D
var _crop_container: Node2D
var _crop_sprites: Dictionary = {} # Vector2i -> Sprite2D
var _crop_textures: Dictionary = {} # crop_id -> Array[Texture2D]

signal tile_dicangkul(coords: Vector2i, is_tilled: bool)
signal tile_disiram(coords: Vector2i)
signal tanaman_ditanam(coords: Vector2i, crop_id: String)
signal tanaman_tumbuh(coords: Vector2i, crop_id: String, new_stage: int)
signal tanaman_dipanen(coords: Vector2i, item_id: String, amount: int)
signal tile_ditolak(coords: Vector2i)


func _ready() -> void:
	if tile_set == null:
		var default_ts = load("res://sprites/ladang_tileset.tres")
		if default_ts:
			tile_set = default_ts

	_probe_shape = RectangleShape2D.new()
	_probe_shape.size = Vector2(TILE_SIZE_PX - 12.0, TILE_SIZE_PX - 12.0)

	# Pasang sprite tanaman di dalam DuniaKampung (y_sort_enabled = true) agar Y-sorting
	# terhadap petani berjalan akurat (tidak menutupi petani saat berdiri di depan tanaman!)
	_crop_container = get_node_or_null(crop_container_node) as Node2D
	if not _crop_container and get_parent():
		_crop_container = get_parent().get_node_or_null("DuniaKampung") as Node2D
	if not _crop_container:
		_crop_container = self

	# Muat tekstur setiap fase tanaman
	for crop_id in CROP_DEFS:
		var arr: Array[Texture2D] = []
		for tex_path in CROP_DEFS[crop_id]["stages"]:
			var tex := load(tex_path) as Texture2D
			arr.append(tex)
		_crop_textures[crop_id] = arr

	# Siapkan petak ladang awal (3x2) di sudut kiri atas Area Ladang
	if ladang_data.is_empty():
		for col in range(11, 14):
			for row in range(12, 14):
				var coords := Vector2i(col, row)
				ladang_data[coords] = {
					"state": "tilled",
					"watered": false,
					"crop": null,
					"growth_stage": 0,
					"growth_timer": 0.0
				}
				set_cell(coords, SOURCE_ID_TILLED, ATLAS_COORDS_TILLED)


func _process(delta: float) -> void:
	if ladang_data.is_empty():
		return

	var now_sec := Time.get_ticks_msec() * 0.004
	for coords in ladang_data.keys():
		var info: Dictionary = ladang_data[coords]
		var crop_id = info.get("crop", null)
		if crop_id == null:
			continue

		var stage: int = int(info.get("growth_stage", 0))
		if stage < MAX_GROWTH_STAGE:
			var def: Dictionary = CROP_DEFS.get(crop_id, {})
			var stage_time: float = float(def.get("grow_time", 6.0))
			var rate: float = 2.0 if info.get("watered", false) else 1.0
			var timer: float = float(info.get("growth_timer", 0.0)) + delta * rate
			if timer >= stage_time:
				timer -= stage_time
				stage += 1
				info["growth_stage"] = stage
				info["growth_timer"] = timer
				# Setelah naik tahap, tanah perlahan mengering agar pemain bisa menyiram lagi
				if info.get("watered", false):
					info["watered"] = false
					set_cell(coords, SOURCE_ID_TILLED, ATLAS_COORDS_TILLED)
				_update_crop_visual(coords, true)
				tanaman_tumbuh.emit(coords, crop_id, stage)
			else:
				info["growth_timer"] = timer
		else:
			# Efek goyangan halus untuk menandakan tanaman siap panen!
			if _crop_sprites.has(coords):
				var spr: Sprite2D = _crop_sprites[coords]
				if is_instance_valid(spr):
					spr.rotation = sin(now_sec + float(coords.x + coords.y)) * 0.06


func get_tile_coords(world_pos: Vector2) -> Vector2i:
	return local_to_map(to_local(world_pos))


func get_tile_center_world(world_pos: Vector2) -> Vector2:
	var coords: Vector2i = get_tile_coords(world_pos)
	return to_global(map_to_local(coords))


func get_tile_center_from_coords(coords: Vector2i) -> Vector2:
	return to_global(map_to_local(coords))


func is_tilled(coords: Vector2i) -> bool:
	return ladang_data.has(coords) and ladang_data[coords].get("state", "") == "tilled"


func is_watered(coords: Vector2i) -> bool:
	return ladang_data.has(coords) and bool(ladang_data[coords].get("watered", false))


func has_crop(coords: Vector2i) -> bool:
	return ladang_data.has(coords) and ladang_data[coords].get("crop", null) != null


func is_in_farmable_zone(coords: Vector2i) -> bool:
	for zone in farmable_zones:
		if zone.has_point(coords):
			return true
	return false


func is_near_farmable_zone(coords: Vector2i, margin: int = 2) -> bool:
	for zone in farmable_zones:
		var expanded := zone.grow(margin)
		if expanded.has_point(coords):
			return true
	return false


func is_point_on_road(world_pos: Vector2) -> bool:
	for r in road_world_rects:
		if r.has_point(world_pos):
			return true
	return false


func is_tile_blocked_by_world(coords: Vector2i, exclude_rids: Array[RID] = []) -> bool:
	var center: Vector2 = get_tile_center_from_coords(coords)
	var tile_rect := Rect2(center - Vector2(TILE_SIZE_PX * 0.45, TILE_SIZE_PX * 0.45), Vector2(TILE_SIZE_PX * 0.9, TILE_SIZE_PX * 0.9))

	for r in road_world_rects:
		if tile_rect.intersects(r):
			return true

	for blocked in blocked_world_rects:
		if tile_rect.intersects(blocked):
			return true

	var world_2d := get_world_2d()
	if world_2d and _probe_shape:
		var query := PhysicsShapeQueryParameters2D.new()
		query.shape = _probe_shape
		query.transform = Transform2D(0.0, center)
		query.collide_with_bodies = true
		query.collide_with_areas = false
		query.exclude = exclude_rids
		var hits := world_2d.direct_space_state.intersect_shape(query, 4)
		for hit in hits:
			var collider = hit.get("collider")
			if collider is StaticBody2D or collider is TileMapLayer:
				return true

	return false


func can_till_tile(coords: Vector2i, exclude_rids: Array[RID] = []) -> bool:
	if not is_in_farmable_zone(coords):
		return false
	if is_tile_blocked_by_world(coords, exclude_rids):
		return false
	# Jangan sampai cangkul tidak sengaja merusak tanaman yang sedang tumbuh
	if has_crop(coords):
		return false
	return true


func can_plant_tile(coords: Vector2i) -> bool:
	return is_tilled(coords) and not has_crop(coords)


func can_water_tile(coords: Vector2i) -> bool:
	return is_tilled(coords)


func can_fertilize_tile(coords: Vector2i) -> bool:
	if not has_crop(coords):
		return false
	return int(ladang_data[coords].get("growth_stage", 0)) < MAX_GROWTH_STAGE


func can_harvest(coords: Vector2i) -> bool:
	if not has_crop(coords):
		return false
	return int(ladang_data[coords].get("growth_stage", 0)) >= MAX_GROWTH_STAGE


func cangkul_at_world_pos(world_pos: Vector2, exclude_rids: Array[RID] = []) -> bool:
	var coords: Vector2i = get_tile_coords(world_pos)
	return cangkul_tile(coords, exclude_rids)


func cangkul_tile(coords: Vector2i, exclude_rids: Array[RID] = []) -> bool:
	if not can_till_tile(coords, exclude_rids):
		tile_ditolak.emit(coords)
		return false

	if is_tilled(coords):
		ladang_data.erase(coords)
		set_cell(coords, -1)
		tile_dicangkul.emit(coords, false)
		return true
	else:
		ladang_data[coords] = {
			"state": "tilled",
			"watered": false,
			"crop": null,
			"growth_stage": 0,
			"growth_timer": 0.0
		}
		set_cell(coords, SOURCE_ID_TILLED, ATLAS_COORDS_TILLED)
		tile_dicangkul.emit(coords, true)
		return true


func plant_crop(coords: Vector2i, crop_id: String) -> bool:
	if not CROP_DEFS.has(crop_id) or not can_plant_tile(coords):
		tile_ditolak.emit(coords)
		return false

	var info: Dictionary = ladang_data[coords]
	info["crop"] = crop_id
	info["growth_stage"] = 0
	info["growth_timer"] = 0.0
	_update_crop_visual(coords, true)
	tanaman_ditanam.emit(coords, crop_id)
	return true


func water_tile(coords: Vector2i) -> bool:
	if not can_water_tile(coords):
		tile_ditolak.emit(coords)
		return false

	ladang_data[coords]["watered"] = true
	set_cell(coords, SOURCE_ID_WET_TILLED, ATLAS_COORDS_TILLED)
	tile_disiram.emit(coords)
	return true


func water_all_tilled_tiles() -> int:
	var count := 0
	for coords in ladang_data.keys():
		if is_tilled(coords) and not is_watered(coords):
			ladang_data[coords]["watered"] = true
			set_cell(coords, SOURCE_ID_WET_TILLED, ATLAS_COORDS_TILLED)
			count += 1
	return count


func fertilize_tile(coords: Vector2i) -> bool:
	if not can_fertilize_tile(coords):
		tile_ditolak.emit(coords)
		return false

	var info: Dictionary = ladang_data[coords]
	var crop_id: String = String(info["crop"])
	var next_stage := mini(MAX_GROWTH_STAGE, int(info.get("growth_stage", 0)) + 1)
	info["growth_stage"] = next_stage
	info["growth_timer"] = 0.0
	info["watered"] = true
	set_cell(coords, SOURCE_ID_WET_TILLED, ATLAS_COORDS_TILLED)
	_update_crop_visual(coords, true)
	tile_disiram.emit(coords)
	tanaman_tumbuh.emit(coords, crop_id, next_stage)
	return true


func advance_overnight_growth() -> int:
	## Dipanggil saat petani tidur hingga pagi: tanaman yang sudah disiram tumbuh +1 tahap
	## dan tanah kembali mengering (akan tersiram otomatis lagi jika pagi harinya hujan).
	var grown_count := 0
	for coords in ladang_data.keys():
		var info: Dictionary = ladang_data[coords]
		var was_watered := bool(info.get("watered", false))
		var crop_id = info.get("crop", null)
		if crop_id != null:
			var stage := int(info.get("growth_stage", 0))
			if was_watered and stage < MAX_GROWTH_STAGE:
				stage = mini(MAX_GROWTH_STAGE, stage + 1)
				info["growth_stage"] = stage
				info["growth_timer"] = 0.0
				grown_count += 1
				_update_crop_visual(coords, false)
				tanaman_tumbuh.emit(coords, String(crop_id), stage)
		if was_watered:
			info["watered"] = false
			set_cell(coords, SOURCE_ID_TILLED, ATLAS_COORDS_TILLED)
	return grown_count


func harvest_crop(coords: Vector2i) -> Dictionary:
	if not can_harvest(coords):
		return {}

	var info: Dictionary = ladang_data[coords]
	var crop_id: String = info["crop"]
	var def: Dictionary = CROP_DEFS.get(crop_id, {})
	var item_id: String = def.get("harvest_item", "")
	var amount: int = randi_range(int(def.get("yield_min", 1)), int(def.get("yield_max", 2)))
	var crop_name: String = def.get("name", crop_id)

	# Hapus tanaman & sprite, pertahankan tanah cangkul agar siap ditanami ulang
	info["crop"] = null
	info["growth_stage"] = 0
	info["growth_timer"] = 0.0
	if _crop_sprites.has(coords):
		var spr: Sprite2D = _crop_sprites[coords]
		if is_instance_valid(spr):
			spr.queue_free()
		_crop_sprites.erase(coords)

	tanaman_dipanen.emit(coords, item_id, amount)
	return { "item_id": item_id, "amount": amount, "crop_name": crop_name }


func _update_crop_visual(coords: Vector2i, animate_pop: bool = false) -> void:
	if not has_crop(coords):
		return

	var info: Dictionary = ladang_data[coords]
	var crop_id: String = info["crop"]
	var stage: int = clampi(int(info.get("growth_stage", 0)), 0, MAX_GROWTH_STAGE)
	var tex_arr: Array = _crop_textures.get(crop_id, [])
	if stage >= tex_arr.size() or tex_arr[stage] == null:
		return

	var spr: Sprite2D
	if _crop_sprites.has(coords) and is_instance_valid(_crop_sprites[coords]):
		spr = _crop_sprites[coords]
	else:
		spr = Sprite2D.new()
		spr.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		# Letakkan titik akar tanaman di sepertiga bawah petak (Y-sort akurat terhadap kaki petani!)
		var world_root: Vector2 = get_tile_center_from_coords(coords) + Vector2(0, 14)
		spr.offset = Vector2(0, -26)
		spr.z_index = 0
		var parent_node: Node2D = _crop_container if _crop_container else self
		parent_node.add_child(spr)
		if parent_node.is_inside_tree():
			spr.global_position = world_root
		else:
			spr.position = world_root
		_crop_sprites[coords] = spr

	spr.texture = tex_arr[stage]
	spr.rotation = 0.0

	if animate_pop:
		spr.scale = Vector2(0.55, 1.35)
		var tw := spr.create_tween()
		tw.tween_property(spr, "scale", Vector2(1.08, 0.94), 0.12).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tw.tween_property(spr, "scale", Vector2.ONE, 0.10).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func get_tile_info(coords: Vector2i) -> Dictionary:
	return ladang_data.get(coords, {})


func serialize() -> Array:
	var out: Array = []
	for coords in ladang_data.keys():
		var info: Dictionary = ladang_data[coords]
		out.append({
			"x": coords.x,
			"y": coords.y,
			"state": String(info.get("state", "tilled")),
			"watered": bool(info.get("watered", false)),
			"crop": info.get("crop", null),
			"growth_stage": int(info.get("growth_stage", 0)),
			"growth_timer": float(info.get("growth_timer", 0.0)),
		})
	return out


func deserialize(entries: Array) -> void:
	# Bersihkan semua petak & sprite tanaman sebelumnya agar state tersinkronisasi penuh
	for coords in _crop_sprites.keys():
		var spr: Sprite2D = _crop_sprites[coords]
		if is_instance_valid(spr):
			spr.queue_free()
	_crop_sprites.clear()
	clear()
	ladang_data.clear()

	for raw in entries:
		if not (raw is Dictionary):
			continue
		var entry: Dictionary = raw
		var coords := Vector2i(int(entry.get("x", 0)), int(entry.get("y", 0)))
		if not is_in_farmable_zone(coords):
			continue

		var state := String(entry.get("state", "tilled"))
		if state != "tilled":
			continue

		var watered := bool(entry.get("watered", false))
		var crop_val = entry.get("crop", null)
		var crop_id: Variant = null
		if crop_val is String and CROP_DEFS.has(crop_val):
			crop_id = crop_val

		var stage := clampi(int(entry.get("growth_stage", 0)), 0, MAX_GROWTH_STAGE) if crop_id != null else 0
		var timer := maxf(0.0, float(entry.get("growth_timer", 0.0))) if crop_id != null else 0.0

		ladang_data[coords] = {
			"state": "tilled",
			"watered": watered,
			"crop": crop_id,
			"growth_stage": stage,
			"growth_timer": timer,
		}
		set_cell(coords, SOURCE_ID_WET_TILLED if watered else SOURCE_ID_TILLED, ATLAS_COORDS_TILLED)
		if crop_id != null:
			_update_crop_visual(coords, false)
