import { useState } from 'react';
import { copyLink, expiresOn } from '../lib/invite-link';

/** The link just made: shown once (only a hash is kept), to copy and pass on. */
export default function InviteLinkBox({ url, expiresAt }: { url: string; expiresAt: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          readOnly
          aria-label="Invite link"
          className="input min-w-0 flex-1 font-mono input-sm"
          value={url}
          onFocus={(event) => event.target.select()}
        />
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            void copyLink(url).then(setCopied);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="text-caption text-ink-muted">
        Anyone with this link can join, once, until {expiresOn(expiresAt)}. It is shown only now:
        you can make a new one from the members list.
      </p>
    </div>
  );
}
