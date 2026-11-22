import 'package:flutter/material.dart';
import '../core/models.dart';
import '../core/theme.dart';
import 'widgets.dart';

/// Tarjeta de incidencia con gestos:
///  - deslizar a la derecha → avanza al siguiente estado
///  - deslizar a la izquierda → regresa al estado anterior
class IssueTile extends StatelessWidget {
  final Issue issue;
  final VoidCallback onTap;
  final Future<void> Function(IssueStatus to)? onMove;
  final bool showProject;

  const IssueTile({super.key, required this.issue, required this.onTap, this.onMove, this.showProject = true});

  @override
  Widget build(BuildContext context) {
    final next = nextStatus(issue.status);
    final prev = prevStatus(issue.status);
    final card = _Card(issue: issue, onTap: onTap, showProject: showProject);
    if (onMove == null) return card;
    return Dismissible(
      key: ValueKey('${issue.id}-${issue.status.name}'),
      direction: next != null && prev != null
          ? DismissDirection.horizontal
          : next != null
              ? DismissDirection.startToEnd
              : DismissDirection.endToStart,
      dismissThresholds: const {DismissDirection.startToEnd: .35, DismissDirection.endToStart: .35},
      background: _SwipeBg(label: next != null ? statusLabel[next]! : '', icon: Icons.arrow_forward, alignLeft: true, dark: true),
      secondaryBackground: _SwipeBg(label: prev != null ? statusLabel[prev]! : '', icon: Icons.undo, alignLeft: false, dark: false),
      confirmDismiss: (dir) async {
        final to = dir == DismissDirection.startToEnd ? next : prev;
        if (to != null) {
          haptic();
          await onMove!(to);
        }
        return false; // la tarjeta no desaparece: cambia de estado
      },
      child: card,
    );
  }
}

class _SwipeBg extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool alignLeft;
  final bool dark;
  const _SwipeBg({required this.label, required this.icon, required this.alignLeft, required this.dark});

  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(
          color: dark ? Palette.black : Palette.ash,
          borderRadius: BorderRadius.circular(Radii.card),
          border: Border.all(color: Palette.black),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 20),
        alignment: alignLeft ? Alignment.centerLeft : Alignment.centerRight,
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (!alignLeft) Text(label.toUpperCase(), style: favorit(12, weight: FontWeight.w700, color: dark ? Palette.white : Palette.black)),
          if (!alignLeft) const SizedBox(width: 8),
          Icon(icon, color: dark ? Palette.white : Palette.black),
          if (alignLeft) const SizedBox(width: 8),
          if (alignLeft) Text(label.toUpperCase(), style: favorit(12, weight: FontWeight.w700, color: dark ? Palette.white : Palette.black)),
        ]),
      );
}

class _Card extends StatelessWidget {
  final Issue issue;
  final VoidCallback onTap;
  final bool showProject;
  const _Card({required this.issue, required this.onTap, required this.showProject});

  @override
  Widget build(BuildContext context) {
    final critical = issue.priority == 'CRITICAL' && issue.status != IssueStatus.DONE;
    return Material(
      color: Palette.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.card),
        side: BorderSide(color: critical ? Palette.black : Palette.concrete, width: critical ? 1.5 : 1),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          decoration: critical ? const BoxDecoration(border: Border(left: BorderSide(color: Palette.black, width: 5))) : null,
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              TypeBadge(issue.type),
              const SizedBox(width: 8),
              Text(issue.key, style: favorit(12, weight: FontWeight.w700)),
              if (showProject && issue.project != null) ...[
                const SizedBox(width: 6),
                Flexible(child: Text('· ${issue.project!.name}', style: favorit(11, color: Palette.stone), overflow: TextOverflow.ellipsis)),
              ],
              const Spacer(),
              PriorityBadge(issue.priority),
            ]),
            const SizedBox(height: 8),
            Text(
              issue.title,
              style: favorit(15, height: 1.3, color: issue.status == IssueStatus.DONE ? Palette.slate : Palette.black)
                  .copyWith(decoration: issue.status == IssueStatus.DONE ? TextDecoration.lineThrough : null),
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 10),
            Row(children: [
              StatusPill(issue.status),
              const SizedBox(width: 8),
              if (issue.storyPoints != null)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                  decoration: BoxDecoration(color: Palette.ash, borderRadius: BorderRadius.circular(100)),
                  child: Text('${issue.storyPoints} pts', style: favorit(10, weight: FontWeight.w700)),
                ),
              const Spacer(),
              if (issue.dueDate != null && issue.status != IssueStatus.DONE) ...[
                Icon(Icons.event, size: 14, color: issue.overdue ? Palette.black : Palette.slate),
                const SizedBox(width: 3),
                Text(issue.overdue ? 'Vencida' : shortDate(issue.dueDate!),
                    style: favorit(11, weight: issue.overdue ? FontWeight.w700 : FontWeight.w400, color: issue.overdue ? Palette.black : Palette.slate)),
                const SizedBox(width: 8),
              ],
              if (issue.status == IssueStatus.CODE_REVIEW && issue.reviewer != null) ...[
                Text('Revisa ', style: favorit(11, color: Palette.slate)),
                Avatar(issue.reviewer, size: 22),
              ],
            ]),
          ]),
        ),
      ),
    );
  }
}
