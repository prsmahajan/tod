import React from 'react';
import Markdown from 'react-markdown';

const siteLinks = new Set(['/support', '/impact', '/mission', '/contact', '/app/subscription']);

export function ChatReply({ text }: { text: string }) {
  return (
    <div className="space-y-2 wrap-break-word [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_a]:underline [&_a]:underline-offset-2">
      <Markdown skipHtml disallowedElements={['img']} urlTransform={url => siteLinks.has(url) ? url : ''} components={{
        a: ({ href, children }) => href ? <a href={href}>{children}</a> : <>{children}</>,
      }}>
        {text}
      </Markdown>
    </div>
  );
}
