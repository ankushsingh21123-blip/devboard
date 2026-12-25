import { useLazyQuery, useMutation, useQuery } from '@apollo/client';
import { useRef, useState } from 'react';
import {
  AUTO_TRIAGE_TASK,
  CREATE_TASK,
  DELETE_TASK,
  GET_PROJECTS,
  GET_TASKS,
  TRIAGE_TASK,
  UPDATE_TASK,
  type Task,
  type TriageSuggestion,
} from '../graphql';
import { AutomationPanel } from './AutomationPanel';

const STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export type Draft = { title: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' };

type Props = {
  projectId: string;
  projectName: string;
  draft?: Draft;
  onDraft(draft: Draft): void;
  onSaved(submitted: Draft): void;
};

export function TaskBoard({ projectId, projectName, draft = { title: '', priority: 'MEDIUM' }, onDraft, onSaved }: Props) {
  const [statusFilter, setStatusFilter] = useState<string>('');
  const titleInput = useRef<HTMLInputElement>(null);
  const [titleInvalid, setTitleInvalid] = useState(false);
  const { title, priority } = draft;
  const setPriority = (value: Draft['priority']) => onDraft({ ...draft, priority: value });
  const revision = useRef(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<TriageSuggestion | null>(null);

  const { data, loading, error, refetch } = useQuery<{ tasks: Task[] }>(GET_TASKS, {
    variables: { projectId, status: statusFilter || undefined },
    fetchPolicy: 'cache-and-network',
  });

  const refresh = {
    refetchQueries: [GET_PROJECTS, GET_TASKS],
    onError: (err: Error) => setFormError(err.message),
  };
  const [createTask, { loading: creating }] = useMutation(CREATE_TASK, refresh);
  const [updateTask, { loading: updating }] = useMutation(UPDATE_TASK, refresh);
  const [autoTriageTask, { loading: applying }] = useMutation(AUTO_TRIAGE_TASK, refresh);
  const [deleteTask, { loading: deleting }] = useMutation(DELETE_TASK, refresh);
  const changing = updating || applying || deleting;
  const [runTriage, { loading: triaging }] = useLazyQuery<{ triageTask: TriageSuggestion }>(TRIAGE_TASK);

  const suggest = async () => {
    const requested = revision.current;
    setFormError(null);
    const result = await runTriage({ variables: { title: title.trim() } });
    if (requested !== revision.current) return;
    if (result.error) setFormError(result.error.message);
    else if (result.data) setSuggestion(result.data.triageTask);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    if (!title.trim()) {
      setTitleInvalid(true);
      setFormError('Task title is required.');
      titleInput.current?.focus();
      return;
    }
    revision.current++;
    setSuggestion(null);
    setFormError(null);
    void createTask({
      onCompleted: () => onSaved(draft),
      variables: { input: { projectId, title: title.trim(), priority } },
    });
  };

  return (
    <section className="card">
      <h2>Tasks — {projectName}</h2>

      <form onSubmit={submit} className="task-form" aria-label="Add task">
        <label className="task-title-field">
          Task title (required)
        <input
          ref={titleInput}
          name="title"
          required
          aria-invalid={titleInvalid || undefined}
          aria-describedby={titleInvalid ? 'task-error' : undefined}
          value={title}
          onChange={(e) => {
            revision.current++;
            onDraft({ ...draft, title: e.target.value });
            setSuggestion(null);
            if (titleInvalid && e.target.value.trim()) { setTitleInvalid(false); setFormError(null); }
          }}
          placeholder="New task title…"
          maxLength={200}
        />
        </label>
        <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} aria-label="Priority">
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
        </select>
        <button
          type="button"
          disabled={creating || triaging || !title.trim()}
          onClick={() => void suggest()}
        >
          {triaging ? 'Checking…' : 'Suggest priority'}
        </button>
        <button type="submit" disabled={creating}>{creating ? 'Adding…' : 'Add task'}</button>
      </form>
      {formError && <p id="task-error" className="error" role="alert">{formError}</p>}
      {suggestion && (
        <div className="suggestion" role="status">
          <p>
            Suggested priority: <strong>{suggestion.suggestedPriority}</strong> · looks like a{' '}
            {suggestion.label.toLowerCase()} task.
          </p>
          <ul>
            {suggestion.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <button type="button" onClick={() => { setPriority(suggestion.suggestedPriority); setSuggestion(null); }}>
            Use {suggestion.suggestedPriority.toLowerCase()} priority
          </button>{' '}
          <button type="button" onClick={() => setSuggestion(null)}>
            Dismiss
          </button>
        </div>
      )}

      <AutomationPanel projectId={projectId} />

      <div className="filters" role="group" aria-label="Filter tasks by status">
        <button className={statusFilter === '' ? 'active' : ''} onClick={() => setStatusFilter('')}>All</button>
        {STATUSES.map((s) => (
          <button key={s} className={statusFilter === s ? 'active' : ''} onClick={() => setStatusFilter(s)}>
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {loading && <p className="muted">Loading tasks…</p>}
      {error && (
        <p className="error" role="alert">
          Could not load tasks: {error.message}{' '}
          <button onClick={() => void refetch()}>Retry</button>
        </p>
      )}
      {!loading && !error && data?.tasks.length === 0 && (
        <p className="muted">No tasks yet — add the first one above.</p>
      )}

      <ul className="task-list">
        {data?.tasks.map((task) => (
          <li key={task.id} className="task">
            <div>
              <strong>{task.title}</strong>
              <span className={`badge priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
              {task.description && <p className="muted">{task.description}</p>}
            </div>
            <div className="task-actions">
              <select
                disabled={changing}
                value={task.status}
                onChange={(e) => {
                  setFormError(null);
                  void updateTask({ variables: { id: task.id, input: { status: e.target.value } } });
                }}
                aria-label={`Status of ${task.title}`}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={changing}
                onClick={() => { setFormError(null); void autoTriageTask({ variables: { id: task.id } }); }}
                title="Set priority automatically from the task title, description, and due date"
              >
                Auto-triage
              </button>
              <button
                className="danger"
                disabled={changing}
                aria-label={`Delete task ${task.title}`}
                onClick={() => {
                  if (window.confirm(`Delete task "${task.title}"?`)) {
                    setFormError(null);
                    void deleteTask({ variables: { id: task.id } });
                  }
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
