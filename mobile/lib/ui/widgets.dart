import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import '../core/models.dart';
import '../core/theme.dart';

// Sin color en la interfaz (DESIGN.md): estado, tipo y prioridad se
// distinguen con relleno, icono y texto.

class StatusPill extends StatelessWidget {
  final IssueStatus status;
  const StatusPill(this.status, {super.key});

  @override
  Widget build(BuildContext context) {
    final (bg, fg, border) = switch (status) {
      IssueStatus.TO_DO => (Palette.white, Palette.slate, Palette.stone),
      IssueStatus.DOING => (Palette.ash, Palette.black, Palette.black),
      IssueStatus.CODE_REVIEW => (Palette.charcoal, Palette.white, Palette.charcoal),
      IssueStatus.DONE => (Palette.black, Palette.white, Palette.black),
    };
    return Container(
      height: 24,
      padding: const EdgeInsets.symmetric(horizontal: 10),
      alignment: Alignment.center,
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(100), border: Border.all(color: border)),
      child: Text(
        (status == IssueStatus.DONE ? '✓ ' : '') + statusLabel[status]!.toUpperCase(),
        style: favorit(10, weight: FontWeight.w700, color: fg),
      ),
    );
  }
}

IconData typeIcon(String type) => switch (type) {
      'BUG' => Icons.bug_report_outlined,
      'STORY' => Icons.bookmark_border,
      'EPIC' => Icons.bolt,
      'SUBTASK' => Icons.account_tree_outlined,
      _ => Icons.check_box_outlined,
    };

class TypeBadge extends StatelessWidget {
  final String type;
  final double size;
  const TypeBadge(this.type, {super.key, this.size = 22});

  @override
  Widget build(BuildContext context) {
    final filled = type == 'BUG' || type == 'EPIC';
    return Semantics(
      label: typeLabel[type],
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: filled ? Palette.black : Palette.white,
          borderRadius: BorderRadius.circular(Radii.small),
          border: Border.all(color: Palette.black),
        ),
        child: Icon(typeIcon(type), size: size * 0.62, color: filled ? Palette.white : Palette.black),
      ),
    );
  }
}

class PriorityBadge extends StatelessWidget {
  final String priority;
  final bool label;
  const PriorityBadge(this.priority, {super.key, this.label = false});

  @override
  Widget build(BuildContext context) {
    if (priority == 'CRITICAL') {
      return Container(
        height: 22,
        padding: const EdgeInsets.symmetric(horizontal: 8),
        decoration: BoxDecoration(color: Palette.black, borderRadius: BorderRadius.circular(100)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          const Icon(Icons.local_fire_department, size: 13, color: Palette.white),
          const SizedBox(width: 3),
          Text('CRÍTICA', style: favorit(10, weight: FontWeight.w700, color: Palette.white)),
        ]),
      );
    }
    final icon = switch (priority) {
      'HIGH' => Icons.keyboard_double_arrow_up,
      'MEDIUM' => Icons.drag_handle,
      'LOW' => Icons.keyboard_arrow_down,
      _ => Icons.keyboard_double_arrow_down,
    };
    final c = priority == 'LOW' || priority == 'LOWEST' ? Palette.stone : Palette.black;
    return Semantics(
      label: 'Prioridad ${priorityLabel[priority]}',
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 18, color: c),
        if (label) Text(priorityLabel[priority]!, style: favorit(12, color: c)),
      ]),
    );
  }
}

class Avatar extends StatelessWidget {
  final AppUser? user;
  final double size;
  final bool inverted;
  const Avatar(this.user, {super.key, this.size = 28, this.inverted = false});

  @override
  Widget build(BuildContext context) {
    if (user == null) {
      return Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Palette.stone)),
        child: Text('?', style: favorit(size * .38, color: Palette.stone)),
      );
    }
    return Semantics(
      label: user!.name,
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: inverted ? Palette.white : Palette.black),
        child: Text(user!.initials, style: GoogleText.initials(size, inverted)),
      ),
    );
  }
}

class GoogleText {
  static TextStyle initials(double size, bool inverted) =>
      favorit(size * .36, weight: FontWeight.w700, color: inverted ? Palette.black : Palette.white).copyWith(letterSpacing: 0);
}

class Tag extends StatelessWidget {
  final String text;
  final bool active;
  const Tag(this.text, {super.key, this.active = false});

  @override
  Widget build(BuildContext context) => Container(
        height: 22,
        padding: const EdgeInsets.symmetric(horizontal: 9),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: active ? Palette.black : Palette.white,
          borderRadius: BorderRadius.circular(100),
          border: Border.all(color: active ? Palette.black : Palette.concrete),
        ),
        child: Text(text.toUpperCase(), style: favorit(10, weight: FontWeight.w700, color: active ? Palette.white : Palette.charcoal)),
      );
}

class EmptyView extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? message;
  final Widget? action;
  const EmptyView({super.key, required this.icon, required this.title, this.message, this.action});

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Icon(icon, size: 44),
            const SizedBox(height: 16),
            Text(title, style: favorit(18, weight: FontWeight.w700), textAlign: TextAlign.center),
            if (message != null) ...[
              const SizedBox(height: 8),
              Text(message!, style: favorit(14, color: Palette.slate), textAlign: TextAlign.center),
            ],
            if (action != null) ...[const SizedBox(height: 20), action!],
          ]),
        ),
      );
}

class ErrorView extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;
  const ErrorView({super.key, required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) => EmptyView(
        icon: Icons.cloud_off_outlined,
        title: 'No pudimos cargar esto',
        message: message,
        action: OutlinedButton(onPressed: onRetry, child: const Text('REINTENTAR')),
      );
}

/// Esqueleto de carga (sin spinner a pantalla completa).
class SkeletonList extends StatefulWidget {
  final int count;
  final double height;
  const SkeletonList({super.key, this.count = 5, this.height = 96});
  @override
  State<SkeletonList> createState() => _SkeletonListState();
}

class _SkeletonListState extends State<SkeletonList> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat(reverse: true);
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FadeTransition(
        opacity: Tween(begin: .45, end: 1.0).animate(_c),
        child: ListView.separated(
          physics: const NeverScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          itemCount: widget.count,
          separatorBuilder: (_, _) => const SizedBox(height: 10),
          itemBuilder: (_, _) => Container(
            height: widget.height,
            decoration: BoxDecoration(color: Palette.ash, borderRadius: BorderRadius.circular(Radii.card)),
          ),
        ),
      );
}

/// Cronómetro que se actualiza cada segundo.
class LiveClock extends StatefulWidget {
  final DateTime since;
  final TextStyle? style;
  const LiveClock(this.since, {super.key, this.style});
  @override
  State<LiveClock> createState() => _LiveClockState();
}

class _LiveClockState extends State<LiveClock> {
  late final Timer _t = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
  @override
  void dispose() {
    _t.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final d = DateTime.now().difference(widget.since);
    String two(int n) => n.toString().padLeft(2, '0');
    return Text('${two(d.inHours)}:${two(d.inMinutes % 60)}:${two(d.inSeconds % 60)}',
        style: (widget.style ?? favorit(16, weight: FontWeight.w700)).copyWith(fontFeatures: const [FontFeature.tabularFigures()]));
  }
}

String shortDate(DateTime d) => DateFormat('d MMM', 'es').format(d);

void haptic() => HapticFeedback.mediumImpact();

void showSnack(BuildContext context, String text, {String? actionLabel, VoidCallback? onAction}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(text),
      duration: const Duration(seconds: 4),
      action: actionLabel != null ? SnackBarAction(label: actionLabel, onPressed: onAction ?? () {}) : null,
    ));
}
