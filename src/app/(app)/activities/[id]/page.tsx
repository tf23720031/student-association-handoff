import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SectionHeading } from "@/components/section-heading";
import { HandoverPreview } from "@/components/handover-preview";
import { experienceLabel, siteCopy } from "@/lib/site-copy";
import { archiveFolderLinks } from "@/lib/archive-folders";
import { resolvedDepartment } from "@/lib/activity-departments";
import {
  createChecklistItem, createTask,
  deleteTask, moveTask, setTaskAssignee,
  updateTask, updateTaskStatus,
  updateArchivedTask, updateArchivedPhase, createArchivedPhase,
  updateActivityDriveLink, deleteArchivedPhase,
  createCollaborationRequest, updateCollaborationStatus,
} from "../actions";

type ChecklistItem = { id: string; content: string; is_completed: boolean; position: number };
type Task = {
  id: string; source_task_id: string | null; name: string; category: string | null; description: string | null;
  status: string; priority: string; deadline_type: string | null; fixed_deadline: string | null;
  position: number;
  relative_days: number | null; deadline_anchor: string | null; anchor_schedule_item_id: string | null; anchor_task_id: string | null;
  assignments?: { members: { id: string; name: string } | null }[]; experiences: Experience[];
  task_checklist_items: ChecklistItem[];
  task_dependencies: { depends_on: { id: string; name: string; status: string } | null }[];
};
type Phase = { id: string; name: string; description: string | null; tasks: Task[] };
type ScheduleItem = { id: string; source_schedule_item_id: string | null; name: string; starts_at: string | null; ends_at: string | null; venue: string | null; note: string | null; position: number };
type Equipment = { id: string; source_equipment_id: string | null; name: string; quantity: number; is_confirmed: boolean; note: string | null; source: string | null; preparation_status: string };
type Experience = { id: string; task_id: string | null; kind: string; content: string };
type HandoverEntry = { id: string; kind: string; content: string; created_at: string };
type Activity = {
  id: string; term_id: string; source_activity_id: string | null; name: string; department: string | null; description: string | null; status: string; activity_date: string | null;
  terms: { name: string; ordinal: number } | null; phases: Phase[]; activity_schedule_items: ScheduleItem[];
  equipment: Equipment[]; document_links: { id: string; name: string; url: string; document_type: string; description: string | null; handover_note: string | null }[]; experiences: Experience[];
  handover_entries?: HandoverEntry[];
};
type Member = { id: string; name: string; department_role?: string | null; profile_id?: string | null; is_active?: boolean };
type CollaborationRequest = { id: string; activity_id: string; owner_department: string; support_department: string; description: string; requested_date: string | null; status: string; note: string | null };
const workDepartments = ["會長", "副會長", "執秘", "總務", "體育股", "美宣股", "器材股", "活動股", "資訊股"];

const statusLabel: Record<string, string> = { todo: "待確認", in_progress: "待確認", blocked: "待確認", completed: "已處理", not_applicable: "本屆不採用" };

export default async function ActivityDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; preview?: string }> }) {
  const { id } = await params;
  const { created, preview } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = await supabase.from("activities").select(`
      id, term_id, source_activity_id, name, department, description, status, activity_date, terms(name, ordinal),
      activity_schedule_items(id, source_schedule_item_id, name, starts_at, ends_at, venue, note, position),
      phases(id, name, description, position, tasks(
        id, source_task_id, name, category, description, status, priority, deadline_type, fixed_deadline, relative_days,
        deadline_anchor, anchor_schedule_item_id, anchor_task_id, position,
        ${user ? "assignments(members(id, name))," : ""} experiences(id, task_id, kind, content),
        task_checklist_items(id, content, is_completed, position),
        task_dependencies!task_dependencies_task_id_fkey(depends_on:tasks!task_dependencies_depends_on_task_id_fkey(id, name, status))
      )), equipment(id, source_equipment_id, name, quantity, is_confirmed, note, source, preparation_status),
      document_links(id, name, url, document_type, description, handover_note), experiences(id, task_id, kind, content)
    `).eq("id", id).order("position", { referencedTable: "activity_schedule_items", ascending: true }).order("position", { referencedTable: "phases", ascending: true }).single();
  if (!data) notFound();
  const activity = data as unknown as Activity;
  const [{ data: profile }, { data: members }, { data: sourceData }, { data: handoverEntries }, { data: collaborationRows }] = await Promise.all([
    user ? supabase.from("profiles").select("role").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    user ? supabase.from("members").select("id, name, department_role, profile_id, is_active").eq("term_id", activity.term_id).order("name") : Promise.resolve({ data: [] }),
    activity.source_activity_id ? supabase.from("activities").select(`
      id, name, department, activity_date, terms(name, ordinal),
      activity_schedule_items(id, name, starts_at, ends_at, venue, note, position),
      equipment(id, name, quantity, note, source, preparation_status),
      document_links(id, name, url, document_type, description, handover_note), experiences(id, task_id, kind, content),
      phases(id, tasks(id, name, experiences(id, task_id, kind, content)))
    `).eq("id", activity.source_activity_id).single() : Promise.resolve({ data: null }),
    supabase.from("handover_entries").select("id, kind, content, created_at").eq("activity_id", activity.id).order("created_at", { ascending: false }),
    user ? supabase.from("collaboration_requests").select("id, activity_id, owner_department, support_department, description, requested_date, status, note").eq("activity_id", activity.id).order("requested_date", { ascending: true, nullsFirst: true }) : Promise.resolve({ data: [] }),
  ]);
  activity.handover_entries = (handoverEntries ?? []) as HandoverEntry[];
  const source = sourceData as unknown as Activity | null;
  const editable = profile?.role === "admin" && activity.status !== "archived" && preview !== "1";
  const tasks = activity.phases.flatMap((phase) => phase.tasks).sort((a, b) => a.position - b.position);
  const memberRows = (members ?? []) as Member[];
  const memberRoles = memberRows.filter((member) => member.profile_id === user?.id && member.is_active).map((member) => member.department_role).filter(Boolean);
  const ownerDepartment = resolvedDepartment(activity.department, activity.name);
  const canCreateCollaboration = profile?.role === "admin" || memberRoles.includes(ownerDepartment);
  const collaborationRequests = (collaborationRows ?? []) as CollaborationRequest[];
  const canUpdateCollaboration = (request: CollaborationRequest) => profile?.role === "admin" || memberRoles.includes(request.owner_department) || memberRoles.includes(request.support_department);

  if (activity.status === "archived") return <ArchivedActivityView activity={activity} editable={profile?.role === "admin" && preview !== "1"} />;

  return (
    <main className="page-wrap activity-detail">
      {created && <div className="notice success">{created === "existing" ? `已開啟既有的本屆${activity.name}。` : `已從上一屆建立本屆${activity.name}。日期、場地、人員、狀態與執行情況都已重設，請依本屆情況調整。`}</div>}
      <section className="detail-hero">
        <SectionHeading label={`${resolvedDepartment(activity.department, activity.name)} · ${activity.status === "archived" ? "ARCHIVE DETAIL" : "ACTIVE PROJECT"}`} title={`${activity.terms?.ordinal ?? "—"}th ${activity.name}`} description={editable ? "編輯本屆成員要執行的工作流程與期限" : "查看今年要執行的工作流程與期限"} />
      </section>
      {activity.handover_entries.length > 0 && <section className="handover-entries-section"><h2>活動交接內容</h2>{activity.handover_entries.map((entry) => <article className="handover-entry-card" key={entry.id}><small>{entry.kind.toUpperCase()} · {new Date(entry.created_at).toLocaleDateString("zh-TW")}</small><p>{entry.content}</p></article>)}</section>}

      <section className="collaboration-section">
        <div className="detail-hero"><SectionHeading label="CROSS-UNIT WORK" title="跨股協作" description="集中記錄協助需求、回覆與處理進度。" /></div>
        {collaborationRequests.length ? collaborationRequests.map((request) => <article className="detail-task" key={request.id}>
          <div className="task-main"><small>{request.owner_department} → {request.support_department} · {request.requested_date || "未設定日期"}</small><h3>{request.description}</h3>{request.note && <p>{request.note}</p>}</div>
          <div className="task-side"><span>{request.status}</span>
            {user && canUpdateCollaboration(request) && activity.status !== "archived" && <form action={updateCollaborationStatus} className="inline-create-form small"><input type="hidden" name="requestId" value={request.id} /><input type="hidden" name="activityId" value={activity.id} /><select name="status" defaultValue={request.status}><option>待確認</option><option>已確認</option><option>本屆不需要</option></select><input name="note" defaultValue={request.note ?? ""} placeholder="更新處理說明" /><button>更新進度</button></form>}
          </div>
        </article>) : <p className="empty-inline">目前沒有跨股協作需求。</p>}
        {user && canCreateCollaboration && activity.status !== "archived" && <form action={createCollaborationRequest} className="admin-form collaboration-create-form">
          <input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="ownerDepartment" value={ownerDepartment} />
          <label>需要協助的股別<select name="supportDepartment" required defaultValue=""><option value="" disabled>選擇協助股別</option>{workDepartments.filter((department) => department !== ownerDepartment).map((department) => <option key={department}>{department}</option>)}</select></label>
          <label>協助事項<input name="description" required maxLength={240} placeholder="說明需要協助的內容" /></label>
          <label>希望完成日期<input name="requestedDate" type="date" /></label>
          <label>補充說明<input name="note" maxLength={1000} placeholder="可留空" /></label>
          <button className="button primary">提出協作需求</button>
        </form>}
      </section>
      <section className="phase-stack">
        {activity.phases.map((phase, phaseIndex) => (
          <details className="phase-block" key={phase.id}>
            <summary><span>{String(phaseIndex + 1).padStart(2, "0")}</span><div><small>PHASE</small><h2>{phase.name}</h2><p>{phase.description}</p></div><b>＋</b></summary>
            <div className="phase-tasks">
              {phase.tasks.sort((a, b) => a.position - b.position).map((task) => <TaskCard key={task.id} task={task} activity={activity} members={(members ?? []) as Member[]} editable={editable} authenticated={Boolean(user)} source={source} allTasks={tasks} />)}
            </div>
            {editable && <form action={createTask} className="inline-create-form"><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="phaseId" value={phase.id} /><input name="category" placeholder="工作分類" /><input name="name" placeholder="新增工作名稱" required /><input name="description" placeholder="工作說明" /><button>新增工作</button></form>}
          </details>
        ))}
      </section>

    </main>
  );
}

function ArchivedActivityView({ activity, editable }: { activity: Activity; editable: boolean }) {
  const driveLink = activity.document_links.find((document) => document.document_type === "drive_folder")?.url ?? archiveFolderLinks[activity.name] ?? "";
  return <main className="page-wrap archive-detail">
    <section className="archive-detail-hero"><SectionHeading label="HANDOVER DETAIL" title={`${activity.terms?.ordinal ?? "—"}th ${activity.name}`} description="編輯給學弟妹看的工作流程" />{!editable && <div className="preview-label">學弟妹看到的內容</div>}</section>
    <section className="archive-workflow"><div className="archive-workflow-heading"><div><div className="section-number">WORKFLOW <span /> HANDOVER</div><h2>工作流程</h2></div>{editable && <details className="phase-editor"><summary aria-label="編輯工作階段">✎ 編輯工作階段</summary><form action={createArchivedPhase} className="phase-create-form"><input type="hidden" name="activityId" value={activity.id} /><input name="name" placeholder="新增工作階段名稱" required /><input name="description" placeholder="階段說明" /><button>新增工作階段</button></form></details>}</div>{driveLink && <a className="archive-folder-link" href={driveLink} target="_blank" rel="noreferrer">查看雲端文件 →</a>}{editable && <details className="phase-editor"><summary>✎ 編輯本屆雲端連結</summary><form action={updateActivityDriveLink} className="phase-create-form"><input type="hidden" name="activityId" value={activity.id} /><select name="term" defaultValue={String(activity.terms?.ordinal ?? "")} aria-label="選擇文件屆別"><option value={String(activity.terms?.ordinal ?? "")}>第 {activity.terms?.ordinal ?? "—"} 屆</option></select><input name="url" type="url" defaultValue={driveLink} placeholder="貼上雲端資料夾連結" required /><button>儲存雲端連結</button></form></details>}{activity.phases.map((phase) => <details key={phase.id}><summary>{phase.name}<span>＋</span></summary><div>{editable && <form action={updateArchivedPhase} className="phase-edit-form"><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="phaseId" value={phase.id} /><input name="name" defaultValue={phase.name} aria-label="工作階段名稱" /><textarea name="description" defaultValue={phase.description ?? ""} placeholder="階段說明" aria-label="階段說明" /><button>儲存工作階段</button></form>} {editable && <form action={deleteArchivedPhase} className="phase-delete-form"><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="phaseId" value={phase.id} /><button>刪除工作階段</button></form>}{phase.tasks.sort((a, b) => a.position - b.position).map((task) => <article key={task.id}><b>{task.name}</b>{task.description && <p>{siteCopy(task.description)}</p>}{editable && <form action={updateArchivedTask}><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="taskId" value={task.id} /><input name="name" defaultValue={task.name} aria-label="工作名稱" /><input name="category" defaultValue={task.category ?? ""} placeholder="工作分類" aria-label="工作分類" /><textarea name="description" defaultValue={task.description ?? ""} placeholder="工作說明" aria-label="工作說明" /><div className="archive-workflow-actions"><button>儲存工作內容</button><HandoverPreview title={task.name} description={siteCopy(task.description)} /></div></form>}</article>)}</div></details>)}</section>
  </main>;
}

function TaskCard({ task, activity, members, editable, authenticated, source, allTasks }: { task: Task; activity: Activity; members: Member[]; editable: boolean; authenticated: boolean; source: Activity | null; allTasks: Task[] }) {
  const waiting = task.task_dependencies.map((item) => item.depends_on).filter((item) => item && item.status !== "completed");
  const previousTask = source?.phases.flatMap((phase) => phase.tasks).find((item) => item.id === task.source_task_id);
  return <div id={`task-${task.id}`} className="detail-task">
    <div className="task-main"><small>{task.category ? `${task.category} · ` : ""}{task.priority.toUpperCase()} · {statusLabel[task.status]}</small><h3>{task.name}</h3><p>{siteCopy(task.description)}</p>
      {waiting.length > 0 && <div className="dependency-note">前置工作：{waiting.map((item) => item?.name).join("、")}</div>}
      {!!task.task_checklist_items.length && <div className="checklist-text">{task.task_checklist_items.sort((a, b) => a.position - b.position).map((item) => <p key={item.id}>{item.content}</p>)}</div>}
      {task.experiences.map((note) => <div className="experience-note" key={note.id}>本屆{experienceLabel[note.kind] ?? "紀錄"}：{siteCopy(note.content)}</div>)}
      {previousTask?.experiences.map((note) => <div className="experience-note previous" key={note.id}>上一屆{experienceLabel[note.kind] ?? "紀錄"}：{siteCopy(note.content)}</div>)}
      {source && (activity.document_links.find((document) => document.document_type === "drive_folder")?.url ?? archiveFolderLinks[activity.name]) && <a className="task-reference-link" href={activity.document_links.find((document) => document.document_type === "drive_folder")?.url ?? archiveFolderLinks[activity.name]} target="_blank" rel="noreferrer">查看歷屆雲端文件 <span>→</span></a>}
      {editable && <details className="edit-disclosure"><summary>修改工作內容</summary><form action={updateTask} className="admin-form task-edit"><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="taskId" value={task.id} /><label>名稱<input name="name" defaultValue={task.name} required /></label><label>分類<input name="category" defaultValue={task.category ?? ""} /></label><label>優先序<select name="priority" defaultValue={task.priority}><option value="low">低</option><option value="medium">中</option><option value="high">高</option><option value="urgent">緊急</option></select></label><label className="span-all">說明<textarea name="description" defaultValue={task.description ?? ""} /></label><label>期限類型<select name="deadlineMode" defaultValue={task.deadline_type === "fixed_date" ? "fixed" : task.deadline_type ? "relative" : "none"}><option value="none">未設定</option><option value="fixed">固定日期</option><option value="relative">相對期限</option></select></label><label>固定日期<input type="date" name="fixedDeadline" defaultValue={task.fixed_deadline ?? ""} /></label><label>相對天數<input type="number" name="relativeDays" defaultValue={task.relative_days ?? 0} /></label><label>相對基準<select name="deadlineAnchor" defaultValue={task.deadline_anchor ?? "activity_start"}><option value="activity_start">活動開始</option><option value="activity_end">活動結束</option><option value="schedule_item">指定日程</option><option value="task_completion">指定工作完成</option></select></label><label>指定日程<select name="anchorScheduleItemId" defaultValue={task.anchor_schedule_item_id ?? ""}><option value="">未指定</option>{activity.activity_schedule_items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>指定工作<select name="anchorTaskId" defaultValue={task.anchor_task_id ?? ""}><option value="">未指定</option>{allTasks.filter((item) => item.id !== task.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button>儲存工作</button></form></details>}
      {editable && <form action={createChecklistItem} className="inline-create-form small"><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="taskId" value={task.id} /><input name="content" placeholder="新增執行步驟" required /><button>新增步驟</button></form>}
    </div>
    <div className="task-side"><span>{formatDeadline(task, activity.activity_date)}</span><small>{authenticated ? (task.assignments ?? []).map((item) => item.members?.name).filter(Boolean).join("、") || "待分配" : "登入後查看個人分工"}</small>
      {authenticated && activity.status !== "archived" && <form action={updateTaskStatus}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="status" value={task.status === "completed" ? "todo" : "completed"} /><button className="task-complete-button">{task.status === "completed" ? "改回待確認" : "標記已處理"}</button></form>}
      {editable && <form action={setTaskAssignee}><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="activityId" value={activity.id} /><select name="memberId" defaultValue={task.assignments?.[0]?.members?.id ?? ""}><option value="">待分配</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><button>指派</button></form>}
      {editable && <div className="task-admin-buttons"><form action={moveTask}><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="direction" value="-1" /><button title="上移">↑</button></form><form action={moveTask}><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="taskId" value={task.id} /><input type="hidden" name="direction" value="1" /><button title="下移">↓</button></form><form action={deleteTask}><input type="hidden" name="activityId" value={activity.id} /><input type="hidden" name="taskId" value={task.id} /><button className="danger-button">刪除</button></form></div>}
    </div>
  </div>;
}

function formatDeadline(task: Task, activityDate: string | null) {
  if (task.deadline_type === "fixed_date") return task.fixed_deadline ?? "日期待確認";
  if (task.deadline_type === "relative_to_activity") {
    const amount = task.relative_days ?? 0;
    const anchor = task.deadline_anchor === "activity_end" ? "活動結束" : task.deadline_anchor === "schedule_item" ? "指定日程" : task.deadline_anchor === "task_completion" ? "前置工作完成" : "活動開始";
    if (!activityDate && task.deadline_anchor === "activity_start") return `${anchor}${amount >= 0 ? "後" : "前"}${Math.abs(amount)} 天（日期待確認）`;
    return `${anchor}${amount >= 0 ? "後" : "前"}${Math.abs(amount)} 天`;
  }
  return "未設定期限";
}

