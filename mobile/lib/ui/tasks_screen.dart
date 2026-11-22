import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../core/realtime.dart';
import '../core/theme.dart';
import '../state/providers.dart';
import 'issue_tile.dart';
import 'timer_banner.dart';
import 'widgets.dart';

/// Pantalla principal del desarrollador: tareas activas con cambio de
/// estado por gestos (lista con swipe o tablero con arrastrar y soltar).
class TasksScreen extends ConsumerStatefulWidget {
  const TasksScreen({super.key});
  @override
  ConsumerState<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends ConsumerState<TasksScreen> {
  bool board = false;
  int tab = 0; // 0 = activas, 1..4 = por estado

  Future<void> move(Issue issue, IssueStatus to) async {
    final from = issue.status;
    try {
      await ref.read(myIssuesProvider.notifier).move(issue, to);
      if (!mounted) return;
      showSnack(context, '${issue.key} → ${statusLabel[to]}', actionLabel: 'DESHACER', onAction: () {
        ref.read(myIssuesProvider.notifier).move(issue.copyWith(status: to), from).catchError((_) {});
      });
    } catch (e) {
      if (mounted) showSnack(context, errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final issuesAsync = ref.watch(myIssuesProvider);
    final sprintOnly = ref.watch(sprintOnlyProvider);

    // Unirse a los rooms de sus proyectos para recibir cambios en vivo
    issuesAsync.whenData((l) => Realtime.instance.joinProjects(l.map((i) => i.projectId)));

    final all = issuesAsync.value ?? [];
    final active = all.where((i) => i.status != IssueStatus.DONE).toList();
    final counts = {for (final s in statusOrder) s: all.where((i) => i.status == s).length};

    List<Issue> visible() {
      if (tab == 0) return active;
      return all.where((i) => i.status == statusOrder[tab - 1]).toList();
    }

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          color: Palette.black,
          onRefresh: () async {
            ref.invalidate(myIssuesProvider);
            ref.invalidate(timerProvider);
            await ref.read(myIssuesProvider.future).catchError((_) => <Issue>[]);
          },
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // Encabezado negro con titular display (DESIGN.md)
              SliverToBoxAdapter(
                child: Container(
                  color: Palette.black,
                  padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Text('TASKMASTER', style: favorit(12, weight: FontWeight.w700, color: Palette.stone)),
                      const Spacer(),
                      _ToggleChip(
                        label: sprintOnly ? 'SPRINT ACTIVO' : 'TODAS',
                        onTap: () => ref.read(sprintOnlyProvider.notifier).toggle(),
                      ),
                    ]),
                    const SizedBox(height: 18),
                    Text('HOLA,\n${(user?.firstName ?? '').toUpperCase()}.', style: foggy(72, color: Palette.white)),
                    const SizedBox(height: 16),
                    Text(
                      active.isEmpty ? 'No tienes tareas pendientes.' : 'Tienes ${active.length} tareas activas · ${counts[IssueStatus.CODE_REVIEW]} en revisión',
                      style: favorit(14, color: Palette.concrete),
                    ),
                  ]),
                ),
              ),
              const SliverToBoxAdapter(child: TimerBanner()),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 8, 4),
                  child: Row(children: [
                    Expanded(
                      child: SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Row(children: [
                          for (var t = 0; t < 5; t++)
                            Padding(
                              padding: const EdgeInsets.only(right: 6),
                              child: _FilterChip(
                                label: t == 0 ? 'Activas · ${active.length}' : '${statusLabel[statusOrder[t - 1]]} · ${counts[statusOrder[t - 1]]}',
                                selected: tab == t,
                                onTap: () => setState(() => tab = t),
                              ),
                            ),
                        ]),
                      ),
                    ),
                    IconButton(
                      tooltip: board ? 'Ver como lista' : 'Ver como tablero',
                      onPressed: () => setState(() => board = !board),
                      icon: Icon(board ? Icons.view_agenda_outlined : Icons.view_column_outlined),
                    ),
                  ]),
                ),
              ),
              if (issuesAsync.isLoading && all.isEmpty)
                const SliverFillRemaining(child: SkeletonList())
              else if (issuesAsync.hasError && all.isEmpty)
                SliverFillRemaining(child: ErrorView(message: errorText(issuesAsync.error!), onRetry: () => ref.invalidate(myIssuesProvider)))
              else if (board)
                SliverToBoxAdapter(child: _Board(issues: all, onMove: move))
              else if (visible().isEmpty)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: EmptyView(
                    icon: Icons.check_circle_outline,
                    title: tab == 0 ? '¡Todo al día!' : 'Nada aquí',
                    message: tab == 0 ? 'Cuando te asignen trabajo aparecerá aquí.' : null,
                  ),
                )
              else ...[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
                    child: Text('Desliza → para avanzar · ← para regresar', style: favorit(11, color: Palette.stone)),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                  sliver: SliverList.separated(
                    itemCount: visible().length,
                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                    itemBuilder: (_, i) {
                      final issue = visible()[i];
                      return IssueTile(issue: issue, onTap: () => context.push('/issue/${issue.id}'), onMove: (to) => move(issue, to));
                    },
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;
  const _FilterChip({required this.label, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        selected: selected,
        child: InkWell(
          borderRadius: BorderRadius.circular(Radii.pill),
          onTap: onTap,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 150),
            height: 36,
            padding: const EdgeInsets.symmetric(horizontal: 14),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: selected ? Palette.black : Palette.white,
              borderRadius: BorderRadius.circular(Radii.pill),
              border: Border.all(color: selected ? Palette.black : Palette.concrete),
            ),
            child: Text(label.toUpperCase(), style: favorit(11, weight: FontWeight.w700, color: selected ? Palette.white : Palette.black)),
          ),
        ),
      );
}

class _ToggleChip extends StatelessWidget {
  final String label;
  final VoidCallback onTap;
  const _ToggleChip({required this.label, required this.onTap});
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.pill),
        child: Container(
          height: 32,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          decoration: BoxDecoration(border: Border.all(color: Palette.white), borderRadius: BorderRadius.circular(Radii.pill)),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.filter_list, size: 14, color: Palette.white),
            const SizedBox(width: 6),
            Text(label, style: favorit(10, weight: FontWeight.w700, color: Palette.white)),
          ]),
        ),
      );
}

/// Tablero táctil: mantén presionada una tarjeta y suéltala en otra columna.
class _Board extends StatelessWidget {
  final List<Issue> issues;
  final Future<void> Function(Issue, IssueStatus) onMove;
  const _Board({required this.issues, required this.onMove});

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width * .82;
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * .68,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
        children: [
          for (final s in statusOrder)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: DragTarget<Issue>(
                onWillAcceptWithDetails: (d) => d.data.status != s,
                onAcceptWithDetails: (d) => onMove(d.data, s),
                builder: (ctx, cand, _) {
                  final col = issues.where((i) => i.status == s).toList();
                  return AnimatedContainer(
                    duration: const Duration(milliseconds: 150),
                    width: width,
                    decoration: BoxDecoration(
                      color: cand.isNotEmpty ? Palette.ash : const Color(0xFFF7F7F7),
                      borderRadius: BorderRadius.circular(Radii.card),
                      border: Border.all(color: cand.isNotEmpty ? Palette.black : Colors.transparent, width: 1.5),
                    ),
                    child: Column(children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
                        child: Row(children: [
                          StatusPill(s),
                          const Spacer(),
                          Text('${col.length}', style: favorit(13, weight: FontWeight.w700)),
                        ]),
                      ),
                      Expanded(
                        child: col.isEmpty
                            ? Center(child: Text('Suelta aquí', style: favorit(12, color: Palette.stone)))
                            : ListView.separated(
                                padding: const EdgeInsets.fromLTRB(8, 0, 8, 12),
                                itemCount: col.length,
                                separatorBuilder: (_, _) => const SizedBox(height: 8),
                                itemBuilder: (_, i) {
                                  final issue = col[i];
                                  final tile = IssueTile(issue: issue, showProject: false, onTap: () => context.push('/issue/${issue.id}'));
                                  return LongPressDraggable<Issue>(
                                    data: issue,
                                    onDragStarted: haptic,
                                    feedback: Material(
                                      color: Colors.transparent,
                                      child: SizedBox(width: width - 16, child: Transform.rotate(angle: .03, child: tile)),
                                    ),
                                    childWhenDragging: Opacity(opacity: .3, child: tile),
                                    child: tile,
                                  );
                                },
                              ),
                      ),
                    ]),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}
