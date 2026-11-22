// Modelos que consume la app (reflejan las respuestas del backend).

// Los nombres coinciden con los enums del backend (se envían tal cual).
// ignore: constant_identifier_names
enum IssueStatus { TO_DO, DOING, CODE_REVIEW, DONE }

const statusOrder = IssueStatus.values;

const statusLabel = {
  IssueStatus.TO_DO: 'Por hacer',
  IssueStatus.DOING: 'En curso',
  IssueStatus.CODE_REVIEW: 'Code Review',
  IssueStatus.DONE: 'Hecho',
};

IssueStatus parseStatus(String s) => IssueStatus.values.firstWhere((e) => e.name == s, orElse: () => IssueStatus.TO_DO);

IssueStatus? nextStatus(IssueStatus s) => s.index < 3 ? IssueStatus.values[s.index + 1] : null;
IssueStatus? prevStatus(IssueStatus s) => s.index > 0 ? IssueStatus.values[s.index - 1] : null;

const priorityLabel = {'CRITICAL': 'Crítica', 'HIGH': 'Alta', 'MEDIUM': 'Media', 'LOW': 'Baja', 'LOWEST': 'Mínima'};
const typeLabel = {'EPIC': 'Épica', 'STORY': 'Historia', 'TASK': 'Tarea', 'BUG': 'Bug', 'SUBTASK': 'Subtarea'};

class AppUser {
  final String id;
  final String name;
  final String email;
  AppUser({required this.id, required this.name, required this.email});
  factory AppUser.fromJson(Map<String, dynamic> j) => AppUser(id: j['id'], name: j['name'] ?? '', email: j['email'] ?? '');

  String get initials => name.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).take(2).map((w) => w[0].toUpperCase()).join();
  String get firstName => name.split(' ').first;
}

class ProjectRef {
  final String id;
  final String key;
  final String name;
  ProjectRef({required this.id, required this.key, required this.name});
  factory ProjectRef.fromJson(Map<String, dynamic> j) => ProjectRef(id: j['id'], key: j['key'] ?? '', name: j['name'] ?? '');
}

class Issue {
  final String id;
  final String projectId;
  final String key;
  final String title;
  final String? description;
  final String type;
  final IssueStatus status;
  final String priority;
  final int? storyPoints;
  final double? estimateHours;
  final DateTime? dueDate;
  final AppUser? assignee;
  final AppUser? reviewer;
  final AppUser? reporter;
  final String? sprintName;
  final ProjectRef? project;
  final List<String> labels;
  final int subtasks;
  final int comments;
  final DateTime statusChangedAt;
  final int loggedMinutes;
  final List<Issue> children;
  final String? parentKey;

  Issue({
    required this.id,
    required this.projectId,
    required this.key,
    required this.title,
    this.description,
    required this.type,
    required this.status,
    required this.priority,
    this.storyPoints,
    this.estimateHours,
    this.dueDate,
    this.assignee,
    this.reviewer,
    this.reporter,
    this.sprintName,
    this.project,
    this.labels = const [],
    this.subtasks = 0,
    this.comments = 0,
    required this.statusChangedAt,
    this.loggedMinutes = 0,
    this.children = const [],
    this.parentKey,
  });

  bool get isCriticalBug => type == 'BUG' && priority == 'CRITICAL';
  bool get overdue => dueDate != null && status != IssueStatus.DONE && dueDate!.isBefore(DateTime.now());

  factory Issue.fromJson(Map<String, dynamic> j) {
    AppUser? u(dynamic v) => v == null ? null : AppUser.fromJson(Map<String, dynamic>.from(v));
    final count = j['_count'] as Map<String, dynamic>?;
    return Issue(
      id: j['id'],
      projectId: j['projectId'],
      key: j['key'],
      title: j['title'],
      description: j['description'],
      type: j['type'],
      status: parseStatus(j['status']),
      priority: j['priority'],
      storyPoints: j['storyPoints'],
      estimateHours: (j['estimateHours'] as num?)?.toDouble(),
      dueDate: j['dueDate'] != null ? DateTime.parse(j['dueDate']).toLocal() : null,
      assignee: u(j['assignee']),
      reviewer: u(j['reviewer']),
      reporter: u(j['reporter']),
      sprintName: j['sprint']?['name'],
      project: j['project'] != null ? ProjectRef.fromJson(Map<String, dynamic>.from(j['project'])) : null,
      labels: List<String>.from(j['labels'] ?? const []),
      subtasks: count?['children'] ?? 0,
      comments: count?['comments'] ?? 0,
      statusChangedAt: DateTime.parse(j['statusChangedAt'] ?? j['updatedAt'] ?? DateTime.now().toIso8601String()).toLocal(),
      loggedMinutes: j['loggedMinutes'] ?? 0,
      children: ((j['children'] as List?) ?? const []).map((c) => Issue.fromJson(Map<String, dynamic>.from(c))).toList(),
      parentKey: j['parent']?['key'],
    );
  }

  Issue copyWith({IssueStatus? status}) => Issue(
        id: id,
        projectId: projectId,
        key: key,
        title: title,
        description: description,
        type: type,
        status: status ?? this.status,
        priority: priority,
        storyPoints: storyPoints,
        estimateHours: estimateHours,
        dueDate: dueDate,
        assignee: assignee,
        reviewer: reviewer,
        reporter: reporter,
        sprintName: sprintName,
        project: project,
        labels: labels,
        subtasks: subtasks,
        comments: comments,
        statusChangedAt: DateTime.now(),
        loggedMinutes: loggedMinutes,
        children: children,
        parentKey: parentKey,
      );
}

class WorkLog {
  final String id;
  final int minutes;
  final DateTime date;
  final String? note;
  final String? issueKey;
  final String? issueTitle;
  final String? issueId;
  final AppUser? user;
  WorkLog({required this.id, required this.minutes, required this.date, this.note, this.issueKey, this.issueTitle, this.issueId, this.user});
  factory WorkLog.fromJson(Map<String, dynamic> j) => WorkLog(
        id: j['id'],
        minutes: j['minutes'],
        date: DateTime.parse(j['date']).toLocal(),
        note: j['note'],
        issueKey: j['issue']?['key'],
        issueTitle: j['issue']?['title'],
        issueId: j['issue']?['id'],
        user: j['user'] != null ? AppUser.fromJson(Map<String, dynamic>.from(j['user'])) : null,
      );
}

class WorkSummary {
  final List<WorkLog> logs;
  final int todayMinutes;
  final int weekMinutes;
  final Map<String, int> byDay;
  WorkSummary({required this.logs, required this.todayMinutes, required this.weekMinutes, required this.byDay});
  factory WorkSummary.fromJson(Map<String, dynamic> j) => WorkSummary(
        logs: (j['logs'] as List).map((e) => WorkLog.fromJson(Map<String, dynamic>.from(e))).toList(),
        todayMinutes: j['todayMinutes'] ?? 0,
        weekMinutes: j['weekMinutes'] ?? 0,
        byDay: Map<String, int>.from((j['byDay'] as Map).map((k, v) => MapEntry(k as String, (v as num).toInt()))),
      );
}

class ActiveTimer {
  final String issueId;
  final String issueKey;
  final String issueTitle;
  final DateTime startedAt;
  ActiveTimer({required this.issueId, required this.issueKey, required this.issueTitle, required this.startedAt});
  factory ActiveTimer.fromJson(Map<String, dynamic> j) => ActiveTimer(
        issueId: j['issueId'],
        issueKey: j['issue']?['key'] ?? '',
        issueTitle: j['issue']?['title'] ?? '',
        startedAt: DateTime.parse(j['startedAt']).toLocal(),
      );
}

class AppNotification {
  final String id;
  final String type;
  final String title;
  final String body;
  final String? issueId;
  final DateTime createdAt;
  final bool read;
  AppNotification({required this.id, required this.type, required this.title, required this.body, this.issueId, required this.createdAt, required this.read});
  bool get important => type == 'CRITICAL_BUG_ASSIGNED' || type == 'REVIEW_REQUESTED';
  factory AppNotification.fromJson(Map<String, dynamic> j) => AppNotification(
        id: j['id'],
        type: j['type'],
        title: j['title'],
        body: j['body'] ?? '',
        issueId: (j['data'] as Map?)?['issueId'],
        createdAt: DateTime.parse(j['createdAt']).toLocal(),
        read: j['readAt'] != null,
      );
}

class Comment {
  final String id;
  final String body;
  final AppUser author;
  final DateTime createdAt;
  Comment({required this.id, required this.body, required this.author, required this.createdAt});
  factory Comment.fromJson(Map<String, dynamic> j) => Comment(
        id: j['id'],
        body: j['body'],
        author: AppUser.fromJson(Map<String, dynamic>.from(j['author'])),
        createdAt: DateTime.parse(j['createdAt']).toLocal(),
      );

  /// Convierte @[Nombre](id) en @Nombre para mostrar.
  String get plainBody => body.replaceAllMapped(RegExp(r'@\[([^\]]+)\]\([a-z0-9]+\)'), (m) => '@${m[1]}');
}

String fmtMinutes(int m) {
  final h = m ~/ 60;
  final min = m % 60;
  if (h == 0) return '$min min';
  return min == 0 ? '$h h' : '$h h $min min';
}
