extends Node2D
class_name LandExpansionWorld

## Pengelola visual & interaksi perluasan lahan di dunia Kampung:
## - Menggambar alas tanah ladang tambahan (untuk upgrade Ladang Utama Lv.2-4 & kapling yang dibeli)
##   serta garis patok pembatas kapling "DIJUAL" di GroundLayer.
## - Menampilkan Papan "DIJUAL" pixel-art di setiap kapling terkunci dan prompt interaksi
##   di atas PapanLadang (744, 744) maupun papan "DIJUAL" saat petani mendekat.

const INTERACT_RADIUS: float = 112.0
const TILE_PX: float = 64.0
const TEX_AREA_LADANG: Texture2D = preload("res://sprites/lingkungan/area_ladang.png")
const LADANG_FRAME_MARGIN: float = 16.0

var _dunia: Node2D = null
var _ground_layer: Node2D = null
var _static_area_ladang: Node2D = null
var _ladang: Ladang = null
var _petani: Node2D = null
var _land_ui: Node = null
var _sfx: Node = null
var _papan_ladang: Node2D = null

var _ground_overlay: Node2D = null
var _plot_patches_holder: Node2D = null
var _main_farm_patch: NinePatchRect = null
var _extra_farm_patches: Dictionary = {} # plot_id -> NinePatchRect
var _papan_prompt: Node2D = null
var _plot_signs: Dictionary = {} # plot_id -> { "node": Node2D, "prompt": Node2D, "pos": Vector2, "name": String, "cost": int }
var _last_hint_ms: int = 0


func _ready() -> void:
	_dunia = get_parent() as Node2D
	if _dunia:
		var root := _dunia.get_parent()
		if root:
			_ground_layer = root.get_node_or_null("GroundLayer") as Node2D
			if _ground_layer:
				_static_area_ladang = _ground_layer.get_node_or_null("AreaLadang") as Node2D
			_ladang = root.get_node_or_null("Ladang") as Ladang
			_land_ui = root.get_node_or_null("LandExpansionUI")
			_sfx = root.get_node_or_null("SfxManager")
		_petani = _dunia.get_node_or_null("petani") as Node2D
		_papan_ladang = _dunia.get_node_or_null("PapanLadang") as Node2D

	_setup_ground_overlay()
	_setup_papan_ladang_prompt()
	_setup_plot_signs()

	if _ladang and _ladang.has_signal("land_expanded"):
		_ladang.land_expanded.connect(_on_land_expanded)

	_refresh_world_visuals()


func _process(_delta: float) -> void:
	if not is_instance_valid(_petani):
		return
	var p_pos: Vector2 = _petani.global_position
	var bob: float = sin(Time.get_ticks_msec() * 0.006) * 3.0

	if is_instance_valid(_papan_ladang) and is_instance_valid(_papan_prompt):
		var near_main: bool = p_pos.distance_to(_papan_ladang.global_position) <= INTERACT_RADIUS
		_papan_prompt.visible = near_main
		if near_main:
			_papan_prompt.position = Vector2(0.0, -78.0 + bob)

	for pid in _plot_signs.keys():
		var entry: Dictionary = _plot_signs[pid]
		var sign_node: Node2D = entry["node"]
		var prompt_node: Node2D = entry["prompt"]
		if not is_instance_valid(sign_node) or not sign_node.visible:
			continue
		var near_plot: bool = p_pos.distance_to(sign_node.global_position) <= INTERACT_RADIUS
		if is_instance_valid(prompt_node):
			prompt_node.visible = near_plot
			if near_plot:
				prompt_node.position = Vector2(0.0, -82.0 + bob)


func _setup_ground_overlay() -> void:
	if not _ground_layer:
		return

	# Sembunyikan sprite AreaLadang statis agar tidak dobel border saat ladang diperluas;
	# gantikan dengan NinePatchRect dinamis memakai tekstur area_ladang.png yang sama persis!
	if is_instance_valid(_static_area_ladang):
		_static_area_ladang.visible = false

	_plot_patches_holder = Node2D.new()
	_plot_patches_holder.name = "LandExpansionPatches"
	_plot_patches_holder.z_index = 0
	_ground_layer.add_child(_plot_patches_holder)

	_main_farm_patch = _create_farm_nine_patch("MainFarmPatch")
	_plot_patches_holder.add_child(_main_farm_patch)

	for p_def in Ladang.EXTRA_PLOT_DEFS:
		var pid: String = String(p_def["id"])
		var patch := _create_farm_nine_patch("ExtraFarmPatch_" + pid)
		patch.visible = false
		_plot_patches_holder.add_child(patch)
		_extra_farm_patches[pid] = patch

	_ground_overlay = Node2D.new()
	_ground_overlay.name = "LandExpansionGroundOverlay"
	_ground_overlay.z_index = 1
	_ground_overlay.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_ground_overlay.draw.connect(_draw_ground_overlay)
	_ground_layer.add_child(_ground_overlay)


func _create_farm_nine_patch(node_name: String) -> NinePatchRect:
	var np := NinePatchRect.new()
	np.name = node_name
	np.texture = TEX_AREA_LADANG
	np.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	np.patch_margin_left = 20
	np.patch_margin_right = 20
	np.patch_margin_top = 20
	np.patch_margin_bottom = 20
	np.axis_stretch_horizontal = NinePatchRect.AXIS_STRETCH_MODE_TILE
	np.axis_stretch_vertical = NinePatchRect.AXIS_STRETCH_MODE_TILE
	np.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return np


func _apply_patch_to_tile_rect(patch: NinePatchRect, tile_rect: Rect2i) -> void:
	var world_r := _tile_rect_to_world(tile_rect)
	patch.position = world_r.position - Vector2(LADANG_FRAME_MARGIN, LADANG_FRAME_MARGIN)
	patch.size = world_r.size + Vector2(LADANG_FRAME_MARGIN * 2.0, LADANG_FRAME_MARGIN * 2.0)


func _setup_papan_ladang_prompt() -> void:
	if not _papan_ladang:
		return
	_papan_prompt = _build_floating_prompt("Kelola Lahan", "Tap / Spasi", Color(0.20, 0.44, 0.18, 0.94))
	_papan_prompt.position = Vector2(0.0, -78.0)
	_papan_prompt.visible = false
	_papan_ladang.add_child(_papan_prompt)


func _setup_plot_signs() -> void:
	if not _dunia:
		return
	for p_def in Ladang.EXTRA_PLOT_DEFS:
		var pid: String = String(p_def["id"])
		var pname: String = String(p_def["name"])
		var cost: int = int(p_def["cost"])
		var spos: Vector2 = p_def["sign_pos"]

		var holder := Node2D.new()
		holder.name = "PapanDijual_" + pid
		holder.position = spos
		holder.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		holder.draw.connect(_draw_for_sale_sign.bind(holder))
		_dunia.add_child(holder)

		# Label kecil "DIJUAL" & harga pada badan papan
		var unshaded := CanvasItemMaterial.new()
		unshaded.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED

		var lbl_tag := Label.new()
		lbl_tag.text = "DIJUAL"
		lbl_tag.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lbl_tag.position = Vector2(-30.0, -54.0)
		lbl_tag.size = Vector2(60.0, 14.0)
		lbl_tag.material = unshaded
		lbl_tag.mouse_filter = Control.MOUSE_FILTER_IGNORE
		lbl_tag.add_theme_font_size_override("font_size", 9)
		lbl_tag.add_theme_color_override("font_color", Color(1.0, 0.96, 0.85))
		lbl_tag.add_theme_color_override("font_outline_color", Color(0.28, 0.05, 0.05))
		lbl_tag.add_theme_constant_override("outline_size", 2)
		holder.add_child(lbl_tag)

		var lbl_price := Label.new()
		lbl_price.text = _format_rupiah_short(cost)
		lbl_price.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lbl_price.position = Vector2(-34.0, -40.0)
		lbl_price.size = Vector2(68.0, 14.0)
		lbl_price.material = unshaded
		lbl_price.mouse_filter = Control.MOUSE_FILTER_IGNORE
		lbl_price.add_theme_font_size_override("font_size", 9)
		lbl_price.add_theme_color_override("font_color", Color(0.20, 0.11, 0.05))
		holder.add_child(lbl_price)

		var prompt := _build_floating_prompt("Beli %s" % pname, "Tap / Spasi", Color(0.74, 0.18, 0.16, 0.95))
		prompt.position = Vector2(0.0, -82.0)
		prompt.visible = false
		holder.add_child(prompt)

		_plot_signs[pid] = {
			"node": holder,
			"prompt": prompt,
			"pos": spos,
			"name": pname,
			"cost": cost,
		}


func _on_land_expanded(_kind: String, _id_or_level: String, _added_tiles: int) -> void:
	_refresh_world_visuals()


func _refresh_world_visuals() -> void:
	if _ladang:
		if is_instance_valid(_main_farm_patch):
			_apply_patch_to_tile_rect(_main_farm_patch, _ladang.get_main_farm_rect())

		for p_def in Ladang.EXTRA_PLOT_DEFS:
			var pid: String = String(p_def["id"])
			var unlocked: bool = _ladang.is_plot_unlocked(pid)
			if _extra_farm_patches.has(pid):
				var patch: NinePatchRect = _extra_farm_patches[pid]
				if is_instance_valid(patch):
					patch.visible = unlocked
					if unlocked:
						_apply_patch_to_tile_rect(patch, p_def["rect"])

		for pid in _plot_signs.keys():
			var entry: Dictionary = _plot_signs[pid]
			var sign_node: Node2D = entry["node"]
			if is_instance_valid(sign_node):
				var unlocked: bool = _ladang.is_plot_unlocked(pid)
				sign_node.visible = not unlocked
				sign_node.queue_redraw()
	if is_instance_valid(_ground_overlay):
		_ground_overlay.queue_redraw()


func try_interact_nearby(player_pos: Vector2) -> bool:
	if not _land_ui or not _land_ui.has_method("open_panel"):
		return false

	# 1. Cek PapanLadang (Kelola / Perluas Ladang Utama)
	if is_instance_valid(_papan_ladang) and player_pos.distance_to(_papan_ladang.global_position) <= INTERACT_RADIUS:
		_land_ui.call("open_panel", "upgrade", "")
		return true

	# 2. Cek Papan DIJUAL di kapling tambahan
	for pid in _plot_signs.keys():
		var entry: Dictionary = _plot_signs[pid]
		var sign_node: Node2D = entry["node"]
		if is_instance_valid(sign_node) and sign_node.visible:
			if player_pos.distance_to(sign_node.global_position) <= INTERACT_RADIUS:
				_land_ui.call("open_panel", "plots", pid)
				return true

	return false


func try_interact_at_world_pos(world_pos: Vector2, player_pos: Vector2) -> bool:
	if not _land_ui or not _land_ui.has_method("open_panel"):
		return false

	# 1. Tap pada PapanLadang atau prompt-nya
	if is_instance_valid(_papan_ladang):
		var local_p: Vector2 = world_pos - _papan_ladang.global_position
		var hit_rect := Rect2(Vector2(-52.0, -118.0), Vector2(104.0, 134.0))
		if hit_rect.has_point(local_p):
			if player_pos.distance_to(_papan_ladang.global_position) <= INTERACT_RADIUS + 36.0:
				_land_ui.call("open_panel", "upgrade", "")
			else:
				_show_too_far_hint(_papan_ladang.global_position + Vector2(0.0, -76.0))
			return true

	# 2. Tap pada salah satu Papan DIJUAL atau prompt-nya
	for pid in _plot_signs.keys():
		var entry: Dictionary = _plot_signs[pid]
		var sign_node: Node2D = entry["node"]
		if not is_instance_valid(sign_node) or not sign_node.visible:
			continue
		var local_s: Vector2 = world_pos - sign_node.global_position
		var hit_rect := Rect2(Vector2(-60.0, -124.0), Vector2(120.0, 140.0))
		if hit_rect.has_point(local_s):
			if player_pos.distance_to(sign_node.global_position) <= INTERACT_RADIUS + 36.0:
				_land_ui.call("open_panel", "plots", pid)
			else:
				_show_too_far_hint(sign_node.global_position + Vector2(0.0, -78.0))
			return true

	return false


func _show_too_far_hint(world_pos: Vector2) -> void:
	var now_ms := Time.get_ticks_msec()
	if now_ms - _last_hint_ms < 950:
		return
	_last_hint_ms = now_ms

	if _sfx and _sfx.has_method("play"):
		_sfx.call("play", "action_denied", -5.5, 0.05)

	if not _dunia:
		return

	var hint := Label.new()
	var mat := CanvasItemMaterial.new()
	mat.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED
	hint.material = mat
	hint.text = "Mendekat ke papan lahan dulu!"
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.z_index = 60
	hint.add_theme_font_size_override("font_size", 12)
	hint.add_theme_color_override("font_color", Color(1.0, 0.95, 0.72))
	hint.add_theme_color_override("font_outline_color", Color(0.11, 0.08, 0.14))
	hint.add_theme_constant_override("outline_size", 4)
	hint.position = world_pos + Vector2(-95.0, -10.0)
	_dunia.add_child(hint)

	var tw := hint.create_tween()
	tw.tween_property(hint, "position:y", hint.position.y - 24.0, 0.90).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.parallel().tween_property(hint, "modulate:a", 0.0, 0.35).set_delay(0.55)
	tw.tween_callback(hint.queue_free)


func _draw_ground_overlay() -> void:
	if not _ladang:
		return

	# Gambar garis batas tali & patok hanya untuk kapling yang masih DIJUAL (terkunci)
	for p_def in Ladang.EXTRA_PLOT_DEFS:
		var pid: String = String(p_def["id"])
		if not _ladang.is_plot_unlocked(pid):
			var world_r := _tile_rect_to_world(p_def["rect"])
			_draw_locked_plot_perimeter(_ground_overlay, world_r)


func _tile_rect_to_world(tile_rect: Rect2i) -> Rect2:
	return Rect2(
		Vector2(float(tile_rect.position.x) * TILE_PX, float(tile_rect.position.y) * TILE_PX),
		Vector2(float(tile_rect.size.x) * TILE_PX, float(tile_rect.size.y) * TILE_PX)
	)


func _draw_farmable_plot_ground(canvas: CanvasItem, world_r: Rect2) -> void:
	var outer := world_r.grow(6.0)
	# Tepi tanah lembut menyatu dengan rumput
	canvas.draw_rect(outer, Color(0.45, 0.33, 0.19, 0.55))
	canvas.draw_rect(world_r, Color(0.56, 0.41, 0.24, 0.72))
	canvas.draw_rect(world_r.grow(-4.0), Color(0.62, 0.46, 0.28, 0.42))

	# Garis bantu grid 64x64 tipis agar rapi saat mencangkul
	var cols: int = int(roundf(world_r.size.x / TILE_PX))
	var rows: int = int(roundf(world_r.size.y / TILE_PX))
	var grid_col := Color(0.32, 0.21, 0.11, 0.24)
	for c in range(1, cols):
		var gx := world_r.position.x + float(c) * TILE_PX
		canvas.draw_line(Vector2(gx, world_r.position.y), Vector2(gx, world_r.end.y), grid_col, 2.0)
	for rw in range(1, rows):
		var gy := world_r.position.y + float(rw) * TILE_PX
		canvas.draw_line(Vector2(world_r.position.x, gy), Vector2(world_r.end.x, gy), grid_col, 2.0)

	# 4 Patok kayu sudut kebun
	var corners: Array[Vector2] = [
		world_r.position,
		Vector2(world_r.end.x, world_r.position.y),
		Vector2(world_r.position.x, world_r.end.y),
		world_r.end,
	]
	for pt in corners:
		canvas.draw_rect(Rect2(pt + Vector2(-5.0, -10.0), Vector2(10.0, 14.0)), Color(0.28, 0.16, 0.08, 1.0))
		canvas.draw_rect(Rect2(pt + Vector2(-3.0, -8.0), Vector2(6.0, 10.0)), Color(0.62, 0.40, 0.20, 1.0))


func _draw_locked_plot_perimeter(canvas: CanvasItem, world_r: Rect2) -> void:
	# Tint rumput lembut + tali pembatas putus-putus + patok kayu
	canvas.draw_rect(world_r, Color(0.95, 0.88, 0.56, 0.10))
	var rope_col := Color(0.96, 0.86, 0.55, 0.85)
	var step: float = 20.0
	var x := world_r.position.x
	while x < world_r.end.x:
		var seg_end := minf(x + 10.0, world_r.end.x)
		canvas.draw_line(Vector2(x, world_r.position.y), Vector2(seg_end, world_r.position.y), rope_col, 2.0)
		canvas.draw_line(Vector2(x, world_r.end.y), Vector2(seg_end, world_r.end.y), rope_col, 2.0)
		x += step
	var y := world_r.position.y
	while y < world_r.end.y:
		var seg_end := minf(y + 10.0, world_r.end.y)
		canvas.draw_line(Vector2(world_r.position.x, y), Vector2(world_r.position.x, seg_end), rope_col, 2.0)
		canvas.draw_line(Vector2(world_r.end.x, y), Vector2(world_r.end.x, seg_end), rope_col, 2.0)
		y += step

	var corners: Array[Vector2] = [
		world_r.position,
		Vector2(world_r.end.x, world_r.position.y),
		Vector2(world_r.position.x, world_r.end.y),
		world_r.end,
	]
	for pt in corners:
		canvas.draw_rect(Rect2(pt + Vector2(-5.0, -10.0), Vector2(10.0, 14.0)), Color(0.30, 0.17, 0.08, 1.0))
		canvas.draw_rect(Rect2(pt + Vector2(-3.0, -8.0), Vector2(6.0, 10.0)), Color(0.76, 0.24, 0.18, 1.0))


func _draw_for_sale_sign(canvas: Node2D) -> void:
	# Bayangan lembut di tanah
	canvas.draw_rect(Rect2(Vector2(-16.0, -3.0), Vector2(32.0, 7.0)), Color(0.08, 0.06, 0.04, 0.32))
	# Tiang kayu
	canvas.draw_rect(Rect2(Vector2(-4.0, -26.0), Vector2(8.0, 26.0)), Color(0.28, 0.16, 0.08, 1.0))
	canvas.draw_rect(Rect2(Vector2(-2.0, -24.0), Vector2(4.0, 22.0)), Color(0.56, 0.35, 0.18, 1.0))
	# Papan utama (outline kayu gelap + latar krem)
	canvas.draw_rect(Rect2(Vector2(-36.0, -60.0), Vector2(72.0, 38.0)), Color(0.28, 0.16, 0.08, 1.0))
	canvas.draw_rect(Rect2(Vector2(-34.0, -58.0), Vector2(68.0, 34.0)), Color(0.98, 0.94, 0.82, 1.0))
	# Pita merah "DIJUAL" di bagian atas papan
	canvas.draw_rect(Rect2(Vector2(-34.0, -58.0), Vector2(68.0, 16.0)), Color(0.78, 0.16, 0.16, 1.0))


func _build_floating_prompt(title: String, sub: String, bg_col: Color) -> Node2D:
	var holder := Node2D.new()
	holder.z_index = 48

	var unshaded := CanvasItemMaterial.new()
	unshaded.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED

	var panel := PanelContainer.new()
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.material = unshaded

	var sb := StyleBoxFlat.new()
	sb.bg_color = bg_col
	sb.border_color = Color(0.99, 0.85, 0.35, 1.0)
	sb.border_width_left = 2
	sb.border_width_top = 2
	sb.border_width_right = 2
	sb.border_width_bottom = 3
	sb.anti_aliasing = false
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 4
	sb.content_margin_bottom = 4
	panel.add_theme_stylebox_override("panel", sb)

	var vbox := VBoxContainer.new()
	vbox.alignment = BoxContainer.ALIGNMENT_CENTER
	vbox.add_theme_constant_override("separation", 1)
	vbox.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_child(vbox)

	var l1 := Label.new()
	l1.text = title
	l1.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l1.material = unshaded
	l1.add_theme_font_size_override("font_size", 11)
	l1.add_theme_color_override("font_color", Color(1.0, 0.98, 0.90))
	l1.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.05))
	l1.add_theme_constant_override("outline_size", 3)
	l1.mouse_filter = Control.MOUSE_FILTER_IGNORE
	vbox.add_child(l1)

	var l2 := Label.new()
	l2.text = sub
	l2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l2.material = unshaded
	l2.add_theme_font_size_override("font_size", 10)
	l2.add_theme_color_override("font_color", Color(1.0, 0.91, 0.45))
	l2.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.05))
	l2.add_theme_constant_override("outline_size", 2)
	l2.mouse_filter = Control.MOUSE_FILTER_IGNORE
	vbox.add_child(l2)

	holder.add_child(panel)
	var min_sz := panel.get_combined_minimum_size()
	panel.size = min_sz
	panel.position = Vector2(-min_sz.x * 0.5, -min_sz.y)
	return holder


func _format_rupiah_short(amount: int) -> String:
	if amount >= 1000:
		return "Rp %dk" % int(roundf(float(amount) / 1000.0))
	return "Rp %d" % amount
