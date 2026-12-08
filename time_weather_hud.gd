extends CanvasLayer
class_name TimeWeatherHUD

## HUD Waktu & Cuaca bergaya pixel kayu hangat di pojok kiri atas layar.
## Seluruh teks menggunakan font pixel kustom (KampungPixel) tanpa font bawaan sistem.

@export var time_weather_node: NodePath = ^"../TimeWeatherManager"
@export var sfx_node: NodePath = ^"../SfxManager"

const TEX_PANEL_WOOD: Texture2D = preload("res://sprites/ui/panel_tas.png")
const TEX_CERAH: Texture2D = preload("res://sprites/ui/icon_weather_cerah.png")
const TEX_BERAWAN: Texture2D = preload("res://sprites/ui/icon_weather_berawan.png")
const TEX_HUJAN: Texture2D = preload("res://sprites/ui/icon_weather_hujan.png")
const TEX_DERAS: Texture2D = preload("res://sprites/ui/icon_weather_deras.png")
const TEX_MALAM: Texture2D = preload("res://sprites/ui/icon_time_malam.png")

var time_weather: TimeWeatherManager = null
var sfx: SfxManager = null

var _panel: NinePatchRect = null
var _controls_row: HBoxContainer = null
var _weather_icon: TextureRect = null
var _day_label: Label = null
var _clock_label: Label = null
var _phase_label: Label = null
var _weather_label: Label = null
var _btn_skip_time: Button = null
var _btn_cycle_weather: Button = null


func _ready() -> void:
	layer = 11
	time_weather = get_node_or_null(time_weather_node) as TimeWeatherManager
	sfx = get_node_or_null(sfx_node) as SfxManager
	if not time_weather and get_parent():
		time_weather = get_parent().get_node_or_null("TimeWeatherManager") as TimeWeatherManager
	if not sfx and get_parent():
		sfx = get_parent().get_node_or_null("SfxManager") as SfxManager

	_build_ui()

	if time_weather:
		time_weather.time_updated.connect(_on_time_updated)
		time_weather.weather_changed.connect(_on_weather_changed)
		time_weather.day_changed.connect(_on_day_changed)

	_refresh_display()


func _unhandled_input(event: InputEvent) -> void:
	if not time_weather or time_weather.is_paused:
		return
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_T:
			_on_skip_time_pressed()
			get_viewport().set_input_as_handled()
		elif event.keycode == KEY_C:
			_on_cycle_weather_pressed()
			get_viewport().set_input_as_handled()


func _build_ui() -> void:
	var root_ctrl := Control.new()
	root_ctrl.name = "TimeWeatherRoot"
	root_ctrl.set_anchors_preset(Control.PRESET_FULL_RECT)
	root_ctrl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root_ctrl)

	# Panel Plakat Kayu Pixel Waktu & Cuaca (Pojok Kiri Atas)
	_panel = NinePatchRect.new()
	_panel.name = "TimeWeatherPanel"
	_panel.texture = TEX_PANEL_WOOD
	_panel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_panel.patch_margin_left = 14
	_panel.patch_margin_top = 14
	_panel.patch_margin_right = 14
	_panel.patch_margin_bottom = 14
	_panel.offset_left = 12.0
	_panel.offset_top = 12.0
	_panel.offset_right = 316.0
	_panel.offset_bottom = 114.0
	_panel.clip_contents = true
	_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	root_ctrl.add_child(_panel)

	var hbox := HBoxContainer.new()
	hbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	hbox.offset_left = 14.0
	hbox.offset_right = -14.0
	hbox.offset_top = 12.0
	hbox.offset_bottom = -12.0
	hbox.add_theme_constant_override("separation", 10)
	hbox.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panel.add_child(hbox)

	# Kotak Ikon Cuaca / Bulan Pixel
	var icon_box := PanelContainer.new()
	icon_box.custom_minimum_size = Vector2(56.0, 56.0)
	icon_box.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	icon_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var icon_style := StyleBoxFlat.new()
	icon_style.bg_color = Color(0.24, 0.16, 0.11, 0.85)
	icon_style.border_width_left = 2
	icon_style.border_width_top = 2
	icon_style.border_width_right = 2
	icon_style.border_width_bottom = 2
	icon_style.border_color = Color(0.76, 0.56, 0.30, 1.0)
	icon_style.anti_aliasing = false
	icon_style.content_margin_left = 5
	icon_style.content_margin_right = 5
	icon_style.content_margin_top = 5
	icon_style.content_margin_bottom = 5
	icon_box.add_theme_stylebox_override("panel", icon_style)
	hbox.add_child(icon_box)

	_weather_icon = TextureRect.new()
	_weather_icon.texture = TEX_CERAH
	_weather_icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_weather_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_weather_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_weather_icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	icon_box.add_child(_weather_icon)

	# Kolom Teks Pixel (Hari, Jam 2x, Fase & Cuaca)
	var text_col := VBoxContainer.new()
	text_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	text_col.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	text_col.add_theme_constant_override("separation", 3)
	text_col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hbox.add_child(text_col)

	_day_label = Label.new()
	_day_label.text = "Senin · Hari 1"
	_day_label.add_theme_font_size_override("font_size", 12)
	_day_label.add_theme_color_override("font_color", Color(0.30, 0.16, 0.08))
	_day_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	text_col.add_child(_day_label)

	var clock_row := HBoxContainer.new()
	clock_row.add_theme_constant_override("separation", 8)
	clock_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	text_col.add_child(clock_row)

	_clock_label = Label.new()
	_clock_label.text = "06:30"
	_clock_label.add_theme_font_size_override("font_size", 24)
	_clock_label.add_theme_color_override("font_color", Color(1.0, 0.97, 0.85))
	_clock_label.add_theme_color_override("font_outline_color", Color(0.18, 0.10, 0.06))
	_clock_label.add_theme_constant_override("outline_size", 4)
	_clock_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	clock_row.add_child(_clock_label)

	_phase_label = Label.new()
	_phase_label.text = "Pagi"
	_phase_label.size_flags_vertical = Control.SIZE_SHRINK_END
	_phase_label.add_theme_font_size_override("font_size", 12)
	_phase_label.add_theme_color_override("font_color", Color(0.62, 0.27, 0.09))
	_phase_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	clock_row.add_child(_phase_label)

	_weather_label = Label.new()
	_weather_label.text = "Cerah"
	_weather_label.add_theme_font_size_override("font_size", 12)
	_weather_label.add_theme_color_override("font_color", Color(0.14, 0.34, 0.48))
	_weather_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	text_col.add_child(_weather_label)

	# Tombol cepat ringkas (+2 Jam & Ganti Cuaca) untuk pengujian mudah di Mobile & Desktop
	_controls_row = HBoxContainer.new()
	_controls_row.name = "TimeWeatherControls"
	_controls_row.offset_left = 14.0
	_controls_row.offset_top = 118.0
	_controls_row.offset_right = 314.0
	_controls_row.offset_bottom = 148.0
	_controls_row.add_theme_constant_override("separation", 8)
	_controls_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root_ctrl.add_child(_controls_row)

	_btn_skip_time = Button.new()
	_btn_skip_time.name = "BtnSkipTime"
	_btn_skip_time.text = "+2 Jam (T)"
	_btn_skip_time.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_btn_skip_time.focus_mode = Control.FOCUS_NONE
	_btn_skip_time.add_theme_font_size_override("font_size", 12)
	_btn_skip_time.pressed.connect(_on_skip_time_pressed)
	_controls_row.add_child(_btn_skip_time)

	_btn_cycle_weather = Button.new()
	_btn_cycle_weather.name = "BtnCycleWeather"
	_btn_cycle_weather.text = "Cuaca (C)"
	_btn_cycle_weather.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_btn_cycle_weather.focus_mode = Control.FOCUS_NONE
	_btn_cycle_weather.add_theme_font_size_override("font_size", 12)
	_btn_cycle_weather.pressed.connect(_on_cycle_weather_pressed)
	_controls_row.add_child(_btn_cycle_weather)


func _on_time_updated(_day_num: int, _hour: int, _minute: int, _phase_name: String) -> void:
	_refresh_display()


func _on_weather_changed(_new_weather: int, _weather_name: String) -> void:
	_refresh_display()


func _on_day_changed(_new_day: int, _day_name: String, _new_weather: int) -> void:
	_refresh_display()


func _on_skip_time_pressed() -> void:
	if time_weather:
		time_weather.advance_time_minutes(120.0)
	if sfx:
		sfx.play("weather_switch", -3.0, 0.06)


func _on_cycle_weather_pressed() -> void:
	if time_weather:
		time_weather.cycle_weather()
	if sfx:
		sfx.play("weather_switch", -3.0, 0.06)


func _refresh_display() -> void:
	if not time_weather:
		return

	if _day_label:
		_day_label.text = "%s · Hari %d" % [time_weather.get_day_name(), time_weather.day_number]
	if _clock_label:
		_clock_label.text = time_weather.get_formatted_time()
	if _phase_label:
		var phase := time_weather.get_phase_name()
		_phase_label.text = phase
		if phase == "Malam":
			_phase_label.add_theme_color_override("font_color", Color(0.18, 0.24, 0.56))
		elif phase == "Senja" or phase == "Sore":
			_phase_label.add_theme_color_override("font_color", Color(0.68, 0.24, 0.08))
		else:
			_phase_label.add_theme_color_override("font_color", Color(0.45, 0.28, 0.08))

	if _weather_label:
		var w_name := time_weather.get_weather_name()
		if time_weather.is_raining():
			_weather_label.text = "%s · Siram" % w_name if w_name.length() > 6 else "%s · Auto Siram" % w_name
		else:
			_weather_label.text = w_name
		if time_weather.is_raining():
			_weather_label.add_theme_color_override("font_color", Color(0.09, 0.34, 0.54))
		else:
			_weather_label.add_theme_color_override("font_color", Color(0.24, 0.36, 0.14))

	if _weather_icon:
		match time_weather.current_weather:
			TimeWeatherManager.WeatherType.CERAH:
				_weather_icon.texture = TEX_MALAM if time_weather.is_night() else TEX_CERAH
			TimeWeatherManager.WeatherType.BERAWAN:
				_weather_icon.texture = TEX_BERAWAN
			TimeWeatherManager.WeatherType.HUJAN:
				_weather_icon.texture = TEX_HUJAN
			TimeWeatherManager.WeatherType.HUJAN_DERAS:
				_weather_icon.texture = TEX_DERAS


func is_point_over_ui(screen_pos: Vector2) -> bool:
	if _panel and _panel.visible and _panel.get_global_rect().has_point(screen_pos):
		return true
	if _controls_row and _controls_row.visible and _controls_row.get_global_rect().has_point(screen_pos):
		return true
	return false
