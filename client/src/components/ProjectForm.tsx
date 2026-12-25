import { useMutation } from '@apollo/client';
import { useRef, useState } from 'react';
import { CREATE_PROJECT, GET_PROJECTS, type Project } from '../graphql';

export function ProjectForm() {
  const revision = useRef(0);
  const nameInput = useRef<HTMLInputElement>(null);
  const [nameInvalid, setNameInvalid] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [createProject, { loading }] = useMutation<{ createProject: Project }>(CREATE_PROJECT, {
    refetchQueries: [{ query: GET_PROJECTS }],
    onError: (err) => setError(err.message),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!name.trim()) {
      setNameInvalid(true);
      setError('Project name is required.');
      nameInput.current?.focus();
      return;
    }
    setError(null);
    const submitted = revision.current;
    void createProject({
      variables: { input: { name: name.trim(), description: description.trim() } },
      onCompleted: () => {
        if (revision.current !== submitted) return;
        setName('');
        setDescription('');
      },
    });
  };

  return (
    <form onChange={() => { revision.current++; }} onSubmit={submit} className="card form" aria-labelledby="new-project-heading">
      <h2 id="new-project-heading">New project</h2>
      <label>
        Name (required)
        <input ref={nameInput} name="name" required aria-invalid={nameInvalid || undefined} aria-describedby={nameInvalid ? 'project-error' : undefined} value={name} onChange={(e) => {
          setName(e.target.value);
          if (nameInvalid && e.target.value.trim()) { setNameInvalid(false); setError(null); }
        }} placeholder="e.g. Portfolio website" maxLength={120} />
      </label>
      <label>
        Description
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" maxLength={1000} />
      </label>
      {error && <p id="project-error" className="error" role="alert">{error}</p>}
      <button type="submit" disabled={loading}>{loading ? 'Creating…' : 'Create project'}</button>
    </form>
  );
}
