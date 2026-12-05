const GROUP_INVITE_URL = 'https://chat.whatsapp.com/BxlyzZMJmIG4JiOZC61ivu?s=sw&p=a&iam=2';

export function WhatsAppJoinButton({ compact = false }) {
  return (
    <a
      href={GROUP_INVITE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={compact ? 'whatsapp-join-btn whatsapp-join-btn-compact' : 'whatsapp-join-btn'}
      aria-label="הצטרפו לקבוצת הוואטסאפ של מד-הגשם"
      title="קבוצת הוואטסאפ של מד-הגשם"
    >
      <svg viewBox="0 0 24 24" className="whatsapp-icon" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5Zm0 1.8a7.7 7.7 0 0 1 6.3 12.1 7.7 7.7 0 0 1-9 2.8l-.4-.1-2.8.8.8-2.7-.2-.4A7.7 7.7 0 0 1 12 4.3Zm-3 3.9c-.2 0-.5.1-.7.3-.2.3-.9.8-.9 2s.9 2.4 1 2.6c.1.1 1.8 2.9 4.5 4 .6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.5-.1 1.4-.6 1.6-1.1.2-.5.2-1 .1-1.1-.1-.1-.2-.2-.5-.3l-1.9-.9c-.2-.1-.4-.1-.6.1l-.8.9c-.1.2-.3.2-.5.1-.3-.1-1.2-.5-2.2-1.4-.8-.7-1.4-1.6-1.6-1.9-.1-.2 0-.4.1-.5l.4-.5c.1-.2.2-.3.2-.5s0-.4-.1-.5c-.1-.2-.6-1.5-.9-2-.2-.4-.4-.4-.6-.4Z"
        />
      </svg>
      {!compact && <span>הצטרפו לקבוצת הוואטסאפ של מד-הגשם</span>}
    </a>
  );
}
