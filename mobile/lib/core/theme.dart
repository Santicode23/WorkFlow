import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Tokens de DESIGN.md: sistema monocromático (negro, blanco y 5 grises).
/// El verde neón solo se usa en pantallas de confirmación.
class Palette {
  static const black = Color(0xFF000000);
  static const white = Color(0xFFFFFFFF);
  static const ash = Color(0xFFEEEEEE);
  static const concrete = Color(0xFFD9D9D9);
  static const charcoal = Color(0xFF333333);
  static const slate = Color(0xFF595959);
  static const stone = Color(0xFF808080);
  static const neon = Color(0xFF7FFEB1);
}

class Radii {
  static const small = 4.0;
  static const card = 8.0;
  static const nav = 20.0;
  static const pill = 40.0;
}

/// Favorit → Inter con tracking 0.06em (regla de marca).
TextStyle favorit(double size, {FontWeight weight = FontWeight.w400, Color color = Palette.black, double? height}) =>
    GoogleFonts.inter(fontSize: size, fontWeight: weight, color: color, letterSpacing: size * 0.06, height: height);

/// Foggy → Antonio Bold. Solo titulares display (≥ 80px según DESIGN.md;
/// en móvil se usa a 72-80px en las pantallas hero).
TextStyle foggy(double size, {Color color = Palette.black}) =>
    GoogleFonts.antonio(fontSize: size, fontWeight: FontWeight.w700, color: color, height: 0.83);

ThemeData buildTheme() {
  final base = ThemeData(useMaterial3: true, brightness: Brightness.light);
  final text = TextTheme(
    headlineLarge: favorit(28, weight: FontWeight.w700, height: 1.22),
    headlineMedium: favorit(24, weight: FontWeight.w700, height: 1.25),
    titleLarge: favorit(18, weight: FontWeight.w700, height: 1.4),
    titleMedium: favorit(16, weight: FontWeight.w700, height: 1.4),
    bodyLarge: favorit(16, height: 1.4),
    bodyMedium: favorit(14, height: 1.33),
    bodySmall: favorit(12, color: Palette.slate, height: 1.21),
    labelLarge: favorit(12, weight: FontWeight.w700),
    labelMedium: favorit(11, weight: FontWeight.w700),
  );
  final pill = RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.pill));
  return base.copyWith(
    scaffoldBackgroundColor: Palette.white,
    colorScheme: const ColorScheme.light(
      primary: Palette.black,
      onPrimary: Palette.white,
      secondary: Palette.charcoal,
      onSecondary: Palette.white,
      surface: Palette.white,
      onSurface: Palette.black,
      surfaceContainerHighest: Palette.ash,
      outline: Palette.concrete,
      error: Palette.black,
    ),
    textTheme: text,
    appBarTheme: AppBarTheme(
      backgroundColor: Palette.white,
      foregroundColor: Palette.black,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: favorit(18, weight: FontWeight.w700),
      shape: const Border(bottom: BorderSide(color: Palette.concrete)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Palette.black,
        foregroundColor: Palette.white,
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
        shape: pill,
        textStyle: favorit(12, weight: FontWeight.w700),
        elevation: 0,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: Palette.black,
        minimumSize: const Size(48, 48),
        side: const BorderSide(color: Palette.black),
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
        shape: pill,
        textStyle: favorit(12, weight: FontWeight.w700),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: Palette.black, shape: pill, textStyle: favorit(12, weight: FontWeight.w700)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Palette.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      hintStyle: favorit(14, color: Palette.stone),
      labelStyle: favorit(12, weight: FontWeight.w700),
      floatingLabelStyle: favorit(12, weight: FontWeight.w700),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.nav), borderSide: const BorderSide(color: Palette.concrete)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.nav), borderSide: const BorderSide(color: Palette.black, width: 1.5)),
      errorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.nav), borderSide: const BorderSide(color: Palette.black, width: 2)),
      focusedErrorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.nav), borderSide: const BorderSide(color: Palette.black, width: 2)),
      errorStyle: favorit(12, weight: FontWeight.w700),
    ),
    cardTheme: CardThemeData(
      color: Palette.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.card), side: const BorderSide(color: Palette.concrete)),
    ),
    dividerTheme: const DividerThemeData(color: Palette.ash, thickness: 1, space: 1),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: Palette.black,
      contentTextStyle: favorit(14, color: Palette.white),
      actionTextColor: Palette.white,
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.card)),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Palette.black,
      indicatorColor: Palette.white,
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => favorit(11, weight: FontWeight.w700, color: s.contains(WidgetState.selected) ? Palette.white : Palette.stone),
      ),
      iconTheme: WidgetStateProperty.resolveWith(
        (s) => IconThemeData(color: s.contains(WidgetState.selected) ? Palette.black : Palette.stone),
      ),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: Palette.white,
      unselectedLabelColor: Palette.slate,
      labelStyle: favorit(12, weight: FontWeight.w700),
      unselectedLabelStyle: favorit(12, weight: FontWeight.w700),
      indicator: BoxDecoration(color: Palette.black, borderRadius: BorderRadius.circular(Radii.pill)),
      indicatorSize: TabBarIndicatorSize.tab,
      dividerColor: Colors.transparent,
      tabAlignment: TabAlignment.start,
      labelPadding: const EdgeInsets.symmetric(horizontal: 14),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Palette.white,
      showDragHandle: true,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: Palette.black, linearTrackColor: Palette.ash),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Palette.black : Colors.transparent),
      side: const BorderSide(color: Palette.black, width: 1.5),
    ),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.android: FadeForwardsPageTransitionsBuilder()}),
  );
}
