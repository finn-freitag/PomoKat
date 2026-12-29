import Link from 'next/link';

import { isUuid, ROLE_LABELS, SHARE_ROLES } from '@pomokat/shared';
import { BlockButton } from '@/components/BlockButton';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Icon } from '@/components/Icon';
import { ReportContentLink } from '@/components/ReportContentLink';
import { requireUser } from '@/lib/auth/current';
import { listMeadows, listTrees } from '@/lib/data/queries';
import { sharesGiven, sharesReceived } from '@/lib/data/shares';
import { createShareAction, deleteShareAction, setShareRoleAction } from './actions';

export const metadata = { title: 'Freigaben' };

export default async function SharesPage(props: PageProps<'/app/shares'>) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const [given, received, meadows, trees] = await Promise.all([sharesGiven(user.id), sharesReceived(user.id), listMeadows(user.id), listTrees(user.id)]);
  const ownMeadows = meadows.filter((m) => m.role === 'owner');
  const ownTrees = trees.filter((t) => t.role === 'owner');
  const presetScope = sp.scope === 'tree' ? 'tree' : 'meadow';
  const presetId = typeof sp.id === 'string' && isUuid(sp.id) ? sp.id : '';
  const options = [
    ...ownMeadows.map((m) => ({ value: `meadow:${m.id}`, label: `Fläche: ${m.name} (${m.tree_count} Bäume)` })),
    ...ownTrees.map((t) => ({ value: `tree:${t.id}`, label: `Baum ${t.label ?? t.short_id} · ${t.meadow_name ?? 'ohne Fläche'}` })),
  ];
  return (
    <div className="container page stack-lg" style={{ maxWidth: 900 }}>
      <div>
        <h1>Freigaben</h1>
        <p className="muted">
          Gib Flächen oder einzelne Bäume an andere Nutzer frei – zum <b>Lesen</b> oder <b>Bearbeiten</b>. Eine Flächenfreigabe gilt für alle Bäume darauf. Freigegebene Daten erscheinen beim Empfänger in Web und
          App mit dem Hinweis „geteilt von …“.
        </p>
      </div>
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Neue Freigabe</h2>
        {options.length ? (
          <ShareForm options={options} preset={presetId ? `${presetScope}:${presetId}` : ''} />
        ) : (
          <p className="muted">Lege zuerst eine Fläche oder einen Baum an.</p>
        )}
      </section>
      <section className="stack">
        <h2>Von dir freigegeben ({given.length})</h2>
        {given.length ? (
          <ul className="list">
            {given.map((s) => (
              <li key={s.id} className="list-item">
                <Icon name={s.scope === 'meadow' ? 'vector-polygon' : 'tree-outline'} color="var(--primary)" />
                <span style={{ flex: 1 }}>
                  <Link href={s.scope === 'meadow' ? `/app/meadows/${s.scope_id}` : `/app/trees/${s.scope_id}`} className="bold">
                    {s.scope_name ?? '(gelöscht)'}
                  </Link>
                  <span className="muted small" style={{ display: 'block' }}>
                    an {s.target_name} (@{s.target_username})
                  </span>
                </span>
                <span className="row" style={{ gap: 6 }}>
                  {SHARE_ROLES.map((r) => (
                    <form key={r.value} action={setShareRoleAction.bind(null, s.id, r.value)}>
                      <button className={`chip ${s.role === r.value ? 'on' : ''}`} aria-pressed={s.role === r.value} title={r.hint}>
                        {r.label}
                      </button>
                    </form>
                  ))}
                  <form action={deleteShareAction.bind(null, s.id)}>
                    <button className="btn danger compact" title="Freigabe entziehen">
                      <Icon name="close" size={20} /> Entziehen
                    </button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Noch nichts freigegeben.</p>
        )}
      </section>
      <section className="stack">
        <h2>Mit dir geteilt ({received.length})</h2>
        {received.length ? (
          <ul className="list">
            {received.map((s) => (
              <li key={s.id} className="list-item">
                <Icon name={s.scope === 'meadow' ? 'vector-polygon' : 'tree-outline'} color="var(--info)" />
                <span style={{ flex: 1 }}>
                  <Link href={s.scope === 'meadow' ? `/app/meadows/${s.scope_id}` : `/app/trees/${s.scope_id}`} className="bold">
                    {s.scope_name ?? '(gelöscht)'}
                  </Link>
                  <span className="muted small" style={{ display: 'block' }}>
                    geteilt von {s.owner_name} (<Link href={`/${s.owner_username}`}>@{s.owner_username}</Link>) · {ROLE_LABELS[s.role]}
                  </span>
                </span>
                <span className="row" style={{ gap: 6 }}>
                  <ReportContentLink
                    path={s.scope === 'meadow' ? `/app/meadows/${s.scope_id}` : `/app/trees/${s.scope_id}`}
                    mailLabel={`${s.scope_name ?? 'Freigabe'} von @${s.owner_username}`}
                    options={[
                      ...(s.scope_name ? [{ type: s.scope, id: s.scope_id, label: s.scope_name }] : []),
                      { type: 'user', id: s.owner_id, label: `${s.owner_name} (@${s.owner_username})` },
                    ]}
                  />
                  <BlockButton userId={s.owner_id} name={`${s.owner_name} (@${s.owner_username})`} />
                  <form action={deleteShareAction.bind(null, s.id)}>
                    <button className="btn ghost compact">Verlassen</button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Niemand hat bisher etwas mit dir geteilt. Dein Benutzername ist @{user.username}.</p>
        )}
      </section>
    </div>
  );
}

function ShareForm({ options, preset }: { options: { value: string; label: string }[]; preset: string }) {
  async function action(prev: Parameters<typeof createShareAction>[0], fd: FormData) {
    'use server';
    const [scope, id] = String(fd.get('target') ?? '').split(':');
    fd.set('scope', scope);
    fd.set('scope_id', id);
    return createShareAction(prev, fd);
  }
  return (
    <ActionForm action={action} resetOnOk>
      <div className="field">
        <label htmlFor="target">Was?</label>
        <select id="target" name="target" className="input" defaultValue={preset || options[0].value} required>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="username">Mit wem? (Benutzername)</label>
        <input id="username" name="username" className="input" placeholder="z. B. streuobst-verein" required autoComplete="off" />
      </div>
      <div className="field">
        <span className="label">Rolle</span>
        <div className="chips">
          {SHARE_ROLES.map((r, i) => (
            <label key={r.value} className="radio-chip">
              <input type="radio" name="role" value={r.value} defaultChecked={i === 0} />
              <span className="chip">{r.label}</span>
            </label>
          ))}
        </div>
        <span className="hint">Lesen: alles ansehen. Bearbeiten: Einträge, Sorten, Fotos und Profil ändern (Sichtbarkeit und Löschen bleiben beim Eigentümer).</span>
      </div>
      <SubmitButton icon="share-variant">Freigeben</SubmitButton>
    </ActionForm>
  );
}
