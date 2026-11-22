import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../core/theme.dart';
import '../state/providers.dart';
import 'widgets.dart';

/// Hoja inferior para registrar horas: atajos rápidos (15 min, 30 min, 1 h…)
/// más ajuste fino con +/− y fecha.
Future<void> showLogTimeSheet(BuildContext context, WidgetRef ref, Issue issue) {
  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    builder: (_) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: _LogTime(issue: issue, parentRef: ref),
    ),
  );
}

class _LogTime extends StatefulWidget {
  final Issue issue;
  final WidgetRef parentRef;
  const _LogTime({required this.issue, required this.parentRef});
  @override
  State<_LogTime> createState() => _LogTimeState();
}

class _LogTimeState extends State<_LogTime> {
  int minutes = 60;
  DateTime date = DateTime.now();
  final note = TextEditingController();
  bool busy = false;

  @override
  void dispose() {
    note.dispose();
    super.dispose();
  }

  Future<void> save() async {
    setState(() => busy = true);
    try {
      await Api.instance.post('/issues/${widget.issue.id}/worklogs', {
        'minutes': minutes,
        'date': DateTime(date.year, date.month, date.day, 12).toUtc().toIso8601String(),
        if (note.text.trim().isNotEmpty) 'note': note.text.trim(),
      });
      final ref = widget.parentRef;
      ref.invalidate(issueDetailProvider(widget.issue.id));
      ref.invalidate(issueWorklogsProvider(widget.issue.id));
      ref.invalidate(worklogSummaryProvider);
      ref.invalidate(myIssuesProvider);
      haptic();
      if (mounted) {
        Navigator.pop(context);
        showSnack(context, 'Registradas ${fmtMinutes(minutes)} en ${widget.issue.key}');
      }
    } catch (e) {
      if (mounted) showSnack(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const quick = [15, 30, 60, 120, 240];
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Registrar horas', style: favorit(24, weight: FontWeight.w700)),
          Text('${widget.issue.key} · ${widget.issue.title}', style: favorit(13, color: Palette.slate), maxLines: 1, overflow: TextOverflow.ellipsis),
          const SizedBox(height: 20),
          Center(child: Text(fmtMinutes(minutes).toUpperCase(), style: foggy(80))),
          const SizedBox(height: 16),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            _Round(icon: Icons.remove, label: 'Restar 15 minutos', onTap: () => setState(() => minutes = (minutes - 15).clamp(15, 1440))),
            const SizedBox(width: 24),
            _Round(icon: Icons.add, label: 'Sumar 15 minutos', onTap: () => setState(() => minutes = (minutes + 15).clamp(15, 1440))),
          ]),
          const SizedBox(height: 16),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final q in quick)
              ChoiceChip(
                label: Text(fmtMinutes(q)),
                selected: minutes == q,
                showCheckmark: false,
                labelStyle: favorit(12, weight: FontWeight.w700, color: minutes == q ? Palette.white : Palette.black),
                selectedColor: Palette.black,
                backgroundColor: Palette.white,
                side: BorderSide(color: minutes == q ? Palette.black : Palette.concrete),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.pill)),
                onSelected: (_) => setState(() => minutes = q),
              ),
          ]),
          const SizedBox(height: 16),
          OutlinedButton.icon(
            icon: const Icon(Icons.event),
            label: Text(DateFormat("EEEE d 'de' MMMM", 'es').format(date).toUpperCase()),
            onPressed: () async {
              final d = await showDatePicker(
                context: context,
                initialDate: date,
                firstDate: DateTime.now().subtract(const Duration(days: 60)),
                lastDate: DateTime.now(),
              );
              if (d != null) setState(() => date = d);
            },
          ),
          const SizedBox(height: 12),
          TextField(controller: note, decoration: const InputDecoration(hintText: '¿Qué hiciste? (opcional)')),
          const SizedBox(height: 20),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: busy ? null : save,
              child: busy
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Palette.white))
                  : const Text('GUARDAR REGISTRO'),
            ),
          ),
        ]),
      ),
    );
  }
}

class _Round extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  const _Round({required this.icon, required this.label, required this.onTap});
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: () {
            haptic();
            onTap();
          },
          child: Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Palette.black, width: 1.5)),
            child: Icon(icon),
          ),
        ),
      );
}
