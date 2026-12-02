import { SelectField, SelectOption } from "./ui/select";
import { readableError } from "../../lib/readableError";
import { titleCase } from "../../lib/titleCase";
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, UsersRound } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { PageHeader } from './PageHeader';

type User = { empId: string; empName: string; userName: string; empRole: string; deletedAt: string | null; lastLoginAt: string | null; mustChangePassword: boolean };
const inputClass = 'mt-1 w-full rounded-md border border-border bg-background p-2 text-sm';
export async function accountRequest(base: string, path: string, body?: unknown, method = 'POST') {
  const response = await fetch(base + path, { credentials: 'include', method: body === undefined && method === 'POST' ? 'GET' : method, headers: { 'Content-Type': 'application/json' }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The request could not be completed.');
  return data;
}
export function PasswordPage({ base, forced = false, onChanged, onCancel }: { base: string; forced?: boolean; onChanged: (user: any) => void; onCancel: () => void }) {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    if (newPassword !== confirmation) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try { const data = await accountRequest(base, '/auth/change-password', { newPassword, ...(!forced ? { currentPassword } : {}) }); setCurrent(''); setPassword(''); setConfirmation(''); onChanged(data.user); }
    catch (error) { setError(readableError(error instanceof Error ? error.message : 'Password could not be changed.')); }
    finally { setBusy(false); }
  };
  return <section className="mx-auto w-full max-w-md rounded-xl border border-border bg-card p-6">
    <h1 className="text-xl font-semibold">{forced ? 'Set your password' : 'Change password'}</h1>
    <p className="my-3 text-sm text-muted-foreground">{forced ? 'Choose a new password before continuing. Your temporary password has been used.' : 'Changing your password signs out your other sessions.'} Use at least 6 characters.</p>
    <form onSubmit={submit} className="space-y-4">
      {!forced && <label className="block text-sm">Current password<input required type="password" autoComplete="current-password" className={inputClass} value={currentPassword} onChange={event => setCurrent(event.target.value)} /></label>}
      <label className="block text-sm">New password<input required minLength={6} maxLength={72} type="password" autoComplete="new-password" className={inputClass} value={newPassword} onChange={event => setPassword(event.target.value)} /></label>
      <label className="block text-sm">Confirm new password<input required type="password" autoComplete="new-password" className={inputClass} value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>{forced ? 'Sign out' : 'Cancel'}</Button><Button variant="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button></div>
    </form>
  </section>;
}
export function UsersPage({ base, actorId }: { base: string; actorId: string }) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<{ user: User | null } | null>(null);
  const editing = editor?.user;
  const editorTrigger = useRef<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState('Staff');
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<{ temporaryPassword: string; expiresAt: string; user: User } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [pending, setPending] = useState<{ user: User; action: 'reset' | 'status' } | null>(null);
  const load = async () => { setLoading(true); try { setUsers(await accountRequest(base, '/users')); } catch (error) { setError(readableError((error as Error).message)); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, [base]);
  const openEditor = (user: User | null, trigger: HTMLButtonElement) => {
    editorTrigger.current = trigger;
    setError('');
    setNotice('');
    setName(user?.empName ?? '');
    setUsername(user?.userName ?? '');
    setRole(user?.empRole ?? 'Staff');
    setEditor({ user });
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editor || busy) return;
    const empName = name.trim();
    if (!empName) { setError('Enter a name.'); return; }
    setBusy(true);
    setError('');
    try {
      if (editing) {
        const changes = {
          ...(empName !== editing.empName ? { empName } : {}),
          ...(username !== editing.userName ? { userName: username } : {}),
          ...(role !== editing.empRole ? { empRole: role } : {}),
        };
        if (Object.keys(changes).length) {
          const { user } = await accountRequest(base, '/users/' + encodeURIComponent(editing.empId), changes, 'PATCH');
          setUsers(current => current.map(entry => entry.empId === user.empId ? user : entry)
            .sort((first, second) => first.empName.localeCompare(second.empName)));
          setNotice(`Changes saved for ${user.empName}.`);
        }
      } else {
        const result = await accountRequest(base, '/users', { empName: titleCase(empName), userName: username, empRole: role });
        setCopied(false);
        setCopyError(false);
        setEditor(null);
        setSecret(result);
        await load();
      }
      setEditor(null);
    } catch (error) {
      setError(readableError((error as Error).message));
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!pending) return;
    setBusy(true); setError('');
    try {
      const path = '/users/' + encodeURIComponent(pending.user.empId);
      if (pending.action === 'reset') { const result = await accountRequest(base, path + '/reset-password', {}); setCopied(false); setCopyError(false); setSecret(result); }
      else await accountRequest(base, path, { active: Boolean(pending.user.deletedAt) }, 'PATCH');
      setPending(null); await load();
    } catch (error) { setPending(null); setError(readableError((error as Error).message)); } finally { setBusy(false); }
  };
  const search = query.trim().toLowerCase();
  const visibleUsers = users.filter(user =>
    user.empName.toLowerCase().includes(search) || user.userName.toLowerCase().includes(search)
  );
  const pressClass = 'min-h-11 transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100';

  return <div className="space-y-5">
    <PageHeader title="Users" description="Manage accounts, roles, and access." action={
      <Button className={pressClass} onClick={event => openEditor(null, event.currentTarget)}><Plus size={16} />Create user</Button>
    } />
    {error && !editor && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger">{error}</p>}
    <div role="status" className={notice ? 'rounded-xl bg-muted px-4 py-3 text-sm' : 'sr-only'}>{notice}</div>
    <section aria-labelledby="accounts-heading" className="overflow-hidden rounded-2xl border border-foreground/10 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 p-3 sm:px-5">
        <div className="flex items-center gap-3">
          <UsersRound size={20} className="text-muted-foreground" aria-hidden="true" />
          <div>
            <h2 id="accounts-heading" className="text-sm font-semibold">Accounts</h2>
            <p className="text-xs tabular-nums text-muted-foreground">{loading ? 'Loading…' : `${visibleUsers.length} of ${users.length} shown`}</p>
          </div>
        </div>
        <label className="relative block w-full sm:w-64">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Search by name or username</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search accounts" className="h-11 w-full rounded-lg border border-foreground/10 bg-background pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
        </label>
      </div>
      <ul aria-label="User accounts" aria-busy={loading}>
        {visibleUsers.map(user => (
          <li key={user.empId} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-foreground/10 px-4 py-4 sm:px-5">
            <div className="flex min-w-0 flex-[2_1_14rem] items-center gap-3">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-xs font-semibold text-foreground">
                {user.empName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{user.empName}{user.empId === actorId && <span className="ml-2 text-xs font-normal text-muted-foreground">You</span>}</p>
                <p className="break-all text-sm text-muted-foreground">{user.userName}</p>
              </div>
            </div>
            <div className="flex flex-[1_1_12rem] flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-medium">{user.empRole}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                <span aria-hidden="true" className={`size-1.5 rounded-full ${user.deletedAt ? 'bg-muted-foreground' : 'bg-primary'}`} />
                {user.deletedAt ? 'Deactivated' : 'Active'}
              </span>
              <div className="basis-full text-xs text-muted-foreground">
                Last login · {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Never'}
                {!user.deletedAt && user.mustChangePassword && <span className="block">Password setup required</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" className={pressClass} disabled={busy} aria-label={`Edit ${user.userName}`} onClick={event => openEditor(user, event.currentTarget)}><Pencil size={14} />Edit</Button>
              <Button variant="ghost" size="sm" className={pressClass} disabled={busy || Boolean(user.deletedAt)} onClick={() => setPending({ user, action: 'reset' })}>Reset password</Button>
              <Button variant="ghost" size="sm" className={pressClass} disabled={busy || user.empId === actorId} onClick={() => setPending({ user, action: 'status' })}>{user.deletedAt ? 'Reactivate' : 'Deactivate'}</Button>
            </div>
          </li>
        ))}
      </ul>
      {!visibleUsers.length && <p className="border-t border-foreground/10 px-5 py-8 text-center text-sm text-muted-foreground">{loading ? 'Loading users…' : search ? 'No accounts match your search.' : error ? 'Accounts could not be loaded.' : 'No users yet.'}</p>}
    </section>
    <Dialog open={Boolean(editor)} onOpenChange={open => { if (!open && !busy) { setEditor(null); setError(''); } }}><DialogContent onCloseAutoFocus={event => {
      if (secret) { event.preventDefault(); return; }
      if (editorTrigger.current?.isConnected) {
        event.preventDefault();
        editorTrigger.current.focus();
      }
    }} onOpenAutoFocus={event => {
      if (window.matchMedia("(any-pointer: coarse)").matches) {
        event.preventDefault();
        (event.currentTarget as HTMLElement).focus();
      }
    }}>
      <DialogHeader>
        <DialogTitle>{editing ? 'Edit user' : 'Create user'}</DialogTitle>
        <DialogDescription>{editing ? `Update account details for ${editing.userName}.` : 'A temporary password will be shown once. It expires in 24 hours.'}</DialogDescription>
      </DialogHeader>
      <form onSubmit={save}>
        <fieldset disabled={busy} className="space-y-4">
          <label className="block text-sm font-medium">Name
            <input required name="name" autoComplete="off" maxLength={100} className={inputClass} value={name} onChange={event => setName(event.target.value)} autoCapitalize="words" />
          </label>
          <label className="block text-sm font-medium">Username
            <input required name="username" autoComplete="off" spellCheck={false} autoCapitalize="none" pattern={username === editing?.userName ? undefined : '[a-zA-Z0-9._\\-]{3,100}'} minLength={username === editing?.userName ? undefined : 3} maxLength={100} className={inputClass} value={username} onChange={event => setUsername(event.target.value)} />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">3–100 letters, numbers, dots, underscores or hyphens.</span>
          </label>
          <label className="block text-sm font-medium">Role
            <SelectField aria-label="Role" disabled={editing?.empId === actorId} value={role} onValueChange={value => setRole(value)}>
              <SelectOption value="Staff">Staff</SelectOption><SelectOption value="Admin">Admin</SelectOption>
              {editing && !['Admin', 'Staff'].includes(editing.empRole) && <SelectOption value={editing.empRole}>{editing.empRole}</SelectOption>}
            </SelectField>
          </label>
          {editing && role !== editing.empRole && <p className="text-sm text-muted-foreground">Changing the role signs the user out of all sessions.</p>}
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" className={pressClass} disabled={busy} onClick={() => { setEditor(null); setError(''); }}>Cancel</Button>
          <Button className={pressClass} disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save changes' : 'Create user'}</Button>
        </div>
      </form>
    </DialogContent></Dialog>
    <Dialog open={Boolean(pending)} onOpenChange={open => { if (!open && !busy) setPending(null); }}><DialogContent><DialogHeader><DialogTitle>{pending?.action === 'reset' ? 'Reset password' : pending?.user.deletedAt ? 'Reactivate user' : 'Deactivate user'}</DialogTitle><DialogDescription>{pending?.user.empName} ({pending?.user.userName}). {pending?.action === 'reset' ? 'This replaces their password and signs out all their sessions.' : pending?.user.deletedAt ? 'Restore access to this account?' : 'Their sessions will end immediately. Their name and audit history will be retained.'}</DialogDescription></DialogHeader><div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setPending(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={apply}>{busy ? 'Saving…' : 'Confirm'}</Button></div></DialogContent></Dialog>
    <Dialog open={Boolean(secret)} onOpenChange={open => { if (!open) { setSecret(null); setCopied(false); } }}><DialogContent><DialogHeader><DialogTitle>Copy temporary password</DialogTitle><DialogDescription>For {secret?.user.userName}. This password is shown only once. Copy it before closing. It expires {secret ? new Date(secret.expiresAt).toLocaleString() : ''} and can be used for one login.</DialogDescription></DialogHeader><input aria-label="Temporary password" readOnly autoComplete="off" className={inputClass + ' font-mono'} value={secret?.temporaryPassword ?? ''} onFocus={event => event.target.select()} /><p role="status" className="text-sm text-muted-foreground">{copied ? 'Copied to clipboard.' : 'Share it securely with the user. They must set a new password.'}</p><p role="alert" className={copyError ? "text-sm text-danger" : "sr-only"}>{copyError ? "Select the temporary password and copy it manually." : ""}</p><div className="flex justify-end gap-2"><Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(secret?.temporaryPassword ?? ''); setCopyError(false); setCopied(true); } catch { setCopied(false); setCopyError(true); } }}>Copy password</Button><Button variant="primary" onClick={() => { setSecret(null); setCopied(false); }}>Done</Button></div></DialogContent></Dialog>
  </div>;
}
