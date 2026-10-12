import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/errors';
import * as membersApi from '../../api/members';
import type { Project } from '../../api/types';
import Modal from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { useAppStore } from '../../store/app-store';
import { toast } from '../../store/toast-store';
import { copyLink, inviteUrl } from './invite-link';
import { InviteLinkBox } from './InviteLinkBox';

// Enough to catch typos ("name@", "name.example.com"); the server has the final say.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emailError(email: string): string | undefined {
  const trimmed = email.trim();
  if (!trimmed) return 'Enter their email.';
  if (!EMAIL.test(trimmed)) return 'Enter a valid email, like name@example.com.';
  return undefined;
}

interface InviteModalProps {
  /** The project they are invited to (one you own). */
  project: Pick<Project, 'id' | 'name'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Invite someone to a project by email. Someone with an account joins at once as an editor and
 * sees it in their notifications. For someone without one, the dialog shows a secret link to pass
 * on: they sign up (or in) and join with it. Someone already in or already invited is refused with
 * the server's reason, and the dialog stays open to fix the email.
 */
export default function InviteModal({ project, open, onOpenChange }: InviteModalProps) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Invite to project"
      description={
        <>
          They join <span className="font-medium text-ink">“{project.name}”</span> as an editor.
        </>
      }
      size="sm"
    >
      {/* A fresh form each time it opens. */}
      {open && <InviteForm project={project} onDone={() => onOpenChange(false)} />}
    </Modal>
  );
}

function InviteForm({
  project,
  onDone,
}: {
  project: InviteModalProps['project'];
  onDone: () => void;
}) {
  const [email, setEmail] = useState('');
  // A mistake shows once the form was sent, and then follows the typing.
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  // Invited someone with no account: their link, to copy (shown this once).
  const [made, setMade] = useState<{ email: string; url: string; expiresAt: string } | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  // Closed while the invite was on its way: its link must not be lost (it is shown only once).
  const open = useRef(true);
  useEffect(() => {
    // Set again when mounted (React's development mode mounts twice).
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const error = emailError(email);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setTried(true);
    setRefused(null);
    if (error) return emailRef.current?.focus();
    setBusy(true);
    try {
      const result = await membersApi.inviteMember(project.id, {
        email: email.trim(),
        role: 'editor',
      });
      if (result.member) {
        toast.success('Invitation sent', {
          description: `${result.member.name} can now edit “${project.name}”.`,
        });
      }
      // This tab isn't told of its own change (live-sync): load the list here if it is shown.
      const { membersOf, fetchMembers } = useAppStore.getState();
      if (membersOf === project.id) void fetchMembers(project.id);
      if (result.invitation && result.token) {
        // No account yet: nothing is sent to them. The dialog shows the link to pass on; closed
        // meanwhile, the link is copied (or shown until closed) instead.
        if (!open.current) {
          void copyLink(
            inviteUrl(result.token),
            `Invite link for ${result.invitation.email} copied`,
          );
          return;
        }
        setBusy(false);
        setMade({
          email: result.invitation.email,
          url: inviteUrl(result.token),
          expiresAt: result.invitation.expiresAt,
        });
        return;
      }
      onDone();
    } catch (failure) {
      setBusy(false);
      if (!(failure instanceof ApiError)) console.error(failure);
      setRefused(failure instanceof ApiError ? failure.message : "Couldn't invite them.");
      emailRef.current?.select();
    }
  };

  if (made) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-body text-ink">
          <span className="font-medium">{made.email}</span> has no account yet. Send them this link:
          they sign up (or in) and join “{project.name}”.
        </p>
        <InviteLinkBox url={made.url} expiresAt={made.expiresAt} />
        <div className="dialog-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setMade(null);
              setEmail('');
              setTried(false);
            }}
          >
            Invite another
          </button>
          <button type="button" className="btn btn-primary" onClick={onDone}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <Input
        ref={emailRef}
        label="Email"
        type="email"
        autoComplete="off"
        placeholder="name@example.com"
        autoFocus
        value={email}
        error={tried ? error : undefined}
        onChange={(event) => {
          setEmail(event.target.value);
          setRefused(null);
        }}
      />
      {refused && (
        <p
          role="alert"
          className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-body text-danger"
        >
          {refused}
        </p>
      )}
      <div className="dialog-footer">
        <Modal.Close asChild>
          <button type="button" className="btn btn-secondary">
            Cancel
          </button>
        </Modal.Close>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Inviting…' : 'Invite'}
        </button>
      </div>
    </form>
  );
}
