import { useMutation, useQuery } from '@apollo/client';
import { useState } from 'react';
import { DELETE_PROJECT, GET_PROJECTS, type Project } from './graphql';
import { ProjectForm } from './components/ProjectForm';
import { TaskBoard, type Draft } from './components/TaskBoard';

export function App() {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [removeError, setRemoveError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data, loading, error, refetch } = useQuery<{ projects: Project[] }>(GET_PROJECTS, {
    fetchPolicy: 'cache-and-network',
  });
  const [deleteProject, { loading: removing }] = useMutation(DELETE_PROJECT, {
    refetchQueries: [{ query: GET_PROJECTS }],
    onError: err => setRemoveError(err.message),
  });

  const selected = data?.projects.find((p) => p.id === selectedId) ?? null;

  return (
    <main className="layout">
      <header>
        <h1>DevBoard</h1>
        <p className="muted">
          A full-stack project &amp; task tracker — React + TypeScript frontend, Node.js + GraphQL API,
          MongoDB storage, with rule-based auto-triage, due-date reminders, and optional Gemini-powered
          project summaries.
        </p>
      </header>

      {loading && <p className="muted">Loading projects…</p>}
      {error && (
        <p className="error" role="alert">
          Could not load projects: {error.message}{' '}
          <button onClick={() => void refetch()}>Retry</button>
        </p>
      )}

      <div className="grid">
        <section className="card">
          <h2>Projects</h2>
          {!loading && !error && data?.projects.length === 0 && (
            <p className="muted">No projects yet — create the first one below.</p>
          )}
          {removeError && <p role="alert" className="error">{removeError}</p>}
          <ul className="project-list">
            {data?.projects.map((project) => (
              <li key={project.id} className={selectedId === project.id ? 'selected' : ''}>
                <button className="project-button" aria-pressed={selectedId === project.id} onClick={() => setSelectedId(project.id)}>
                  <strong>{project.name}</strong>
                  <span className="muted">
                    {project.doneCount}/{project.taskCount} done · {project.status}
                  </span>
                  {project.description && <span className="muted">{project.description}</span>}
                </button>
                <button
                  className="danger small"
                  disabled={removing}
                  aria-label={`Delete project ${project.name}`}
                  onClick={() => {
                    if (window.confirm(`Delete project "${project.name}" and all its tasks?`)) {
                      setRemoveError('');
                      void deleteProject({
                        variables: { id: project.id },
                        onCompleted: () => {
                          setSelectedId(current => current === project.id ? null : current);
                          setDrafts(current => {
                            const next = { ...current };
                            delete next[project.id];
                            return next;
                          });
                        },
                      });
                    }
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <ProjectForm />
        </section>

        {selected ? (
          <TaskBoard key={selected.id} projectId={selected.id} projectName={selected.name}
            draft={drafts[selected.id]}
            onDraft={draft => setDrafts(all => ({ ...all, [selected.id]: draft }))}
            onSaved={submitted => setDrafts(all => all[selected.id] === submitted
              ? { ...all, [selected.id]: { ...submitted, title: '' } }
              : all)}
          />
        ) : (
          <section className="card">
            <h2>Tasks</h2>
            <p className="muted">Select a project to see and manage its tasks.</p>
          </section>
        )}
      </div>
    </main>
  );
}
