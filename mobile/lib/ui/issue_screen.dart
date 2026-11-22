import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../core/theme.dart';
import '../state/providers.dart';
import 'log_time_sheet.dart';
import 'timer_banner.dart';
import 'widgets.dart';

/// Detalle de incidencia: cambio de estado con botones grandes, subtareas,
/// tiempo (cronómetro y registro manual) y comentarios.
class IssueScreen extends ConsumerWidget {
  final String issueId;
  const IssueScreen({super.key, required this.issueId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(issueDetailProvider(issueId));
    return Scaffold(
      appBar: AppBar(title: Text(async.value?.key ?? 'Incidencia')),
      body: async.when(
        loading: () => const SkeletonList(count: 4, height: 120),
        error: (e, _) => ErrorView(message: errorText(e), onRetry: () => ref.invalidate(issueDetailProvider(issueId))),
        data: (issue) => RefreshIndicator(
          color: Palette.black,
          onRefresh: () async {
            ref.invalidate(issueDetailProvider(issueId));
            ref.invalidate(commentsProvider(issueId));
            ref.invalidate(issueWorklogsProvider(issueId));
          },
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 40),
            children: [
              Row(children: [
                TypeBadge(issue.type, size: 26),
                const SizedBox(width: 10),
                Text(typeLabel[issue.type]!.toUpperCase(), style: favorit(12, weight: FontWeight.w700)),
                if (issue.parentKey != null) Text('  ·  ${issue.parentKey}', style: favorit(12, color: Palette.slate)),
                const Spacer(),
                PriorityBadge(issue.priority, label: true),
              ]),
              const SizedBox(height: 14),
              Text(issue.title, style: favorit(24, weight: FontWeight.w700, height: 1.25)),
              const SizedBox(height: 20),
              _StatusStepper(issue: issue),
              const SizedBox(height: 24),
              _InfoGrid(issue: issue),
              if ((issue.description ?? '').trim().isNotEmpty) ...[
                const SizedBox(height: 24),
                _Section('Descripción'),
                Text(issue.description!, style: favorit(15, height: 1.5, color: Palette.charcoal)),
              ],
              if (issue.children.isNotEmpty) ...[
                const SizedBox(height: 24),
                _Subtasks(issue: issue),
              ],
              const SizedBox(height: 24),
              _TimeCard(issue: issue),
              const SizedBox(height: 24),
              _Comments(issueId: issue.id),
            ],
          ),
        ),
      ),
    );
  }
}

class _Section extends StatelessWidget {
  final String text;
  const _Section(this.text);
  @override
  Widget build(BuildContext context) =>
      Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(text.toUpperCase(), style: favorit(12, weight: FontWeight.w700)));
}

/// Los 4 estados del flujo como botones táctiles grandes (≥ 48px).
class _StatusStepper extends ConsumerWidget {
  final Issue issue;
  const _StatusStepper({required this.issue});

  Future<void> _change(BuildContext context, WidgetRef ref, IssueStatus to) async {
    if (to == issue.status) return;
    haptic();
    try {
      await ref.read(myIssuesProvider.notifier).move(issue, to);
    } catch (_) {
      // La incidencia puede no estar en "mis tareas" (p. ej. soy revisor)
      try {
        await Api.instance.patch('/issues/${issue.id}/status', {'status': to.name});
      } catch (e) {
        if (context.mounted) showSnack(context, errorText(e));
        return;
      }
    }
    ref.invalidate(issueDetailProvider(issue.id));
    refreshWork(ref, issueId: issue.id);
    if (context.mounted) showSnack(context, 'Estado: ${statusLabel[to]}');
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      _Section('Estado'),
      Row(children: [
        for (final s in statusOrder) ...[
          Expanded(
            child: Semantics(
              button: true,
              selected: s == issue.status,
              label: 'Cambiar a ${statusLabel[s]}',
              child: InkWell(
                borderRadius: BorderRadius.circular(Radii.card),
                onTap: () => _change(context, ref, s),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  height: 64,
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  decoration: BoxDecoration(
                    color: s == issue.status ? Palette.black : (s.index < issue.status.index ? Palette.ash : Palette.white),
                    borderRadius: BorderRadius.circular(Radii.card),
                    border: Border.all(color: s == issue.status ? Palette.black : Palette.concrete),
                  ),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Icon(
                      s.index < issue.status.index || (s == issue.status && s == IssueStatus.DONE) ? Icons.check : _icon(s),
                      size: 18,
                      color: s == issue.status ? Palette.white : Palette.black,
                    ),
                    const SizedBox(height: 4),
                    Text(statusLabel[s]!, textAlign: TextAlign.center, style: favorit(10, weight: FontWeight.w700, color: s == issue.status ? Palette.white : Palette.black)),
                  ]),
                ),
              ),
            ),
          ),
          if (s != IssueStatus.DONE) const SizedBox(width: 6),
        ],
      ]),
    ]);
  }

  IconData _icon(IssueStatus s) => switch (s) {
        IssueStatus.TO_DO => Icons.radio_button_unchecked,
        IssueStatus.DOING => Icons.play_arrow,
        IssueStatus.CODE_REVIEW => Icons.visibility_outlined,
        IssueStatus.DONE => Icons.flag_outlined,
      };
}

class _InfoGrid extends StatelessWidget {
  final Issue issue;
  const _InfoGrid({required this.issue});

  @override
  Widget build(BuildContext context) {
    Widget row(String label, Widget value) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 9),
          child: Row(children: [
            SizedBox(width: 120, child: Text(label, style: favorit(12, color: Palette.slate))),
            Expanded(child: value),
          ]),
        );
    Widget person(AppUser? u) => Row(children: [
          Avatar(u, size: 24),
          const SizedBox(width: 8),
          Flexible(child: Text(u?.name ?? 'Sin asignar', style: favorit(14), overflow: TextOverflow.ellipsis)),
        ]);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
      decoration: BoxDecoration(border: Border.all(color: Palette.concrete), borderRadius: BorderRadius.circular(Radii.card)),
      child: Column(children: [
        row('Responsable', person(issue.assignee)),
        const Divider(),
        row('Revisor', person(issue.reviewer)),
        const Divider(),
        row('Sprint', Text(issue.sprintName ?? 'Backlog', style: favorit(14))),
        if (issue.storyPoints != null) ...[const Divider(), row('Story points', Text('${issue.storyPoints}', style: favorit(14, weight: FontWeight.w700)))],
        if (issue.dueDate != null) ...[
          const Divider(),
          row(
            'Vencimiento',
            Text(
              DateFormat("d 'de' MMMM, HH:mm", 'es').format(issue.dueDate!) + (issue.overdue ? ' · VENCIDA' : ''),
              style: favorit(14, weight: issue.overdue ? FontWeight.w700 : FontWeight.w400),
            ),
          ),
        ],
        if (issue.labels.isNotEmpty) ...[
          const Divider(),
          row('Etiquetas', Wrap(spacing: 6, runSpacing: 6, children: [for (final l in issue.labels) Tag(l)])),
        ],
      ]),
    );
  }
}

class _Subtasks extends ConsumerWidget {
  final Issue issue;
  const _Subtasks({required this.issue});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final done = issue.children.where((c) => c.status == IssueStatus.DONE).length;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        _Section('Subtareas'),
        const Spacer(),
        Text('$done/${issue.children.length}', style: favorit(12, weight: FontWeight.w700)),
      ]),
      ClipRRect(
        borderRadius: BorderRadius.circular(100),
        child: LinearProgressIndicator(value: issue.children.isEmpty ? 0 : done / issue.children.length, minHeight: 6),
      ),
      const SizedBox(height: 8),
      for (final c in issue.children)
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          value: c.status == IssueStatus.DONE,
          onChanged: (v) async {
            haptic();
            try {
              await Api.instance.patch('/issues/${c.id}/status', {'status': v == true ? 'DONE' : 'TO_DO'});
              ref.invalidate(issueDetailProvider(issue.id));
              ref.invalidate(myIssuesProvider);
            } catch (e) {
              if (context.mounted) showSnack(context, errorText(e));
            }
          },
          title: Text(c.title,
              style: favorit(14, color: c.status == IssueStatus.DONE ? Palette.stone : Palette.black)
                  .copyWith(decoration: c.status == IssueStatus.DONE ? TextDecoration.lineThrough : null)),
          subtitle: Text(c.key, style: favorit(11, color: Palette.stone)),
        ),
    ]);
  }
}

/// Tiempo registrado + cronómetro + registro manual.
class _TimeCard extends ConsumerWidget {
  final Issue issue;
  const _TimeCard({required this.issue});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timer = ref.watch(timerProvider).value;
    final running = timer?.issueId == issue.id;
    final logs = ref.watch(issueWorklogsProvider(issue.id)).value ?? [];
    final pct = issue.estimateHours != null && issue.estimateHours! > 0 ? (issue.loggedMinutes / 60 / issue.estimateHours!).clamp(0.0, 1.0) : null;

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: Palette.black, borderRadius: BorderRadius.circular(Radii.card)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('TIEMPO', style: favorit(12, weight: FontWeight.w700, color: Palette.stone)),
        const SizedBox(height: 6),
        running
            ? LiveClock(timer!.startedAt, style: foggy(64, color: Palette.white))
            : Text(fmtMinutes(issue.loggedMinutes), style: favorit(28, weight: FontWeight.w700, color: Palette.white)),
        const SizedBox(height: 4),
        Text(
          running
              ? 'Cronómetro en marcha · ${fmtMinutes(issue.loggedMinutes)} registradas'
              : issue.estimateHours != null
                  ? 'registradas de ${issue.estimateHours!.toStringAsFixed(issue.estimateHours! % 1 == 0 ? 0 : 1)} h estimadas'
                  : 'registradas · sin estimación',
          style: favorit(12, color: Palette.concrete),
        ),
        if (pct != null) ...[
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: BorderRadius.circular(100),
            child: LinearProgressIndicator(value: pct, minHeight: 6, color: Palette.white, backgroundColor: Palette.charcoal),
          ),
        ],
        const SizedBox(height: 16),
        Row(children: [
          Expanded(
            child: FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: Palette.white, foregroundColor: Palette.black),
              icon: Icon(running ? Icons.stop : Icons.play_arrow),
              label: Text(running ? 'DETENER' : 'CRONÓMETRO'),
              onPressed: () async {
                haptic();
                if (running) {
                  await stopTimer(context, ref);
                } else {
                  try {
                    await Api.instance.post('/issues/${issue.id}/timer/start');
                    ref.invalidate(timerProvider);
                    if (context.mounted) showSnack(context, 'Cronómetro iniciado en ${issue.key}');
                  } catch (e) {
                    if (context.mounted) showSnack(context, errorText(e));
                  }
                }
                ref.invalidate(issueDetailProvider(issue.id));
                ref.invalidate(issueWorklogsProvider(issue.id));
              },
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(foregroundColor: Palette.white, side: const BorderSide(color: Palette.white)),
              icon: const Icon(Icons.add),
              label: const Text('REGISTRAR'),
              onPressed: () => showLogTimeSheet(context, ref, issue),
            ),
          ),
        ]),
        if (logs.isNotEmpty) ...[
          const SizedBox(height: 16),
          const Divider(color: Palette.charcoal),
          for (final l in logs.take(5))
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(children: [
                Avatar(l.user, size: 22, inverted: true),
                const SizedBox(width: 10),
                Text(fmtMinutes(l.minutes), style: favorit(13, weight: FontWeight.w700, color: Palette.white)),
                const SizedBox(width: 10),
                Expanded(child: Text(l.note ?? '', style: favorit(12, color: Palette.concrete), overflow: TextOverflow.ellipsis)),
                Text(shortDate(l.date), style: favorit(11, color: Palette.stone)),
              ]),
            ),
        ],
      ]),
    );
  }
}

class _Comments extends ConsumerStatefulWidget {
  final String issueId;
  const _Comments({required this.issueId});
  @override
  ConsumerState<_Comments> createState() => _CommentsState();
}

class _CommentsState extends ConsumerState<_Comments> {
  final _c = TextEditingController();
  bool _sending = false;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_c.text.trim().isEmpty) return;
    setState(() => _sending = true);
    try {
      await Api.instance.post('/issues/${widget.issueId}/comments', {'body': _c.text.trim()});
      _c.clear();
      ref.invalidate(commentsProvider(widget.issueId));
      if (mounted) FocusScope.of(context).unfocus();
    } catch (e) {
      if (mounted) showSnack(context, errorText(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final comments = ref.watch(commentsProvider(widget.issueId));
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      _Section('Comentarios'),
      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(
          child: TextField(
            controller: _c,
            minLines: 1,
            maxLines: 4,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(hintText: 'Escribe un comentario…'),
          ),
        ),
        const SizedBox(width: 8),
        IconButton.filled(
          style: IconButton.styleFrom(backgroundColor: Palette.black, minimumSize: const Size(48, 48)),
          tooltip: 'Enviar comentario',
          onPressed: _sending ? null : _send,
          icon: _sending
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Palette.white))
              : const Icon(Icons.send, color: Palette.white, size: 20),
        ),
      ]),
      const SizedBox(height: 14),
      comments.when(
        loading: () => const LinearProgressIndicator(),
        error: (e, _) => Text(errorText(e)),
        data: (list) => list.isEmpty
            ? Text('Sin comentarios todavía.', style: favorit(13, color: Palette.slate))
            : Column(children: [
                for (final c in list.reversed)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 14),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Avatar(c.author, size: 30),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text.rich(TextSpan(children: [
                            TextSpan(text: c.author.name, style: favorit(13, weight: FontWeight.w700)),
                            TextSpan(text: '  ${DateFormat('d MMM, HH:mm', 'es').format(c.createdAt)}', style: favorit(11, color: Palette.stone)),
                          ])),
                          const SizedBox(height: 3),
                          Text(c.plainBody, style: favorit(14, height: 1.45)),
                        ]),
                      ),
                    ]),
                  ),
              ]),
      ),
    ]);
  }
}
