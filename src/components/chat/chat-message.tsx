"use client";

import Markdown, { type Components } from "react-markdown";
import { isStaticToolUIPart } from "ai";
import { memo, useState } from "react";

import { lookupRole } from "~/components/chat/tools/lookup-role";
import { type Approvals, ToolPart } from "~/components/chat/tools/tool-part";
import { ReceiptViewer } from "~/components/expenses/receipt-viewer";
import type { ChatUIMessage } from "~/lib/chat-types";

/**
 * Lo que el modelo puede pintar. Ni imágenes ni enlaces: una foto de ticket con
 * instrucciones escondidas podría hacerlo cargar una URL con tus datos.
 */
const HEADINGS = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
const ALLOWED = ["p", "ul", "ol", "li", "strong", "em", "code", ...HEADINGS];

/** Un título dentro de una respuesta es sólo una línea con más peso. */
const Lead: Components["h1"] = ({ children }) => (
  <p className="font-medium">{children}</p>
);

const COMPONENTS: Components = {
  ...Object.fromEntries(HEADINGS.map((tag) => [tag, Lead])),
  ul: ({ children }) => (
    <ul className="list-disc space-y-1 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal space-y-1 pl-5">{children}</ol>
  ),
  strong: ({ children }) => <strong className="font-medium">{children}</strong>,
};

export const UserMessage = memo(function UserMessage({
  message,
}: {
  message: ChatUIMessage;
}) {
  const text = message.parts
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n")
    .trim();
  const photos = message.parts.flatMap((part) =>
    part.type === "file" && part.mediaType.startsWith("image/")
      ? [part.url]
      : [],
  );

  return (
    <div className="chat-enter flex flex-col items-end gap-2">
      {photos.length > 0 ? (
        <ul className="flex flex-wrap justify-end gap-2">
          {photos.map((url) => (
            <li key={url}>
              <SentPhoto url={url} />
            </li>
          ))}
        </ul>
      ) : null}
      {text ? (
        <p className="bg-secondary text-title max-w-[85%] rounded-xl px-4 py-2 leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap">
          <span className="sr-only">Tú: </span>
          {text}
        </p>
      ) : null}
    </div>
  );
});

function SentPhoto({ url }: { url: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Ver la foto en grande"
        className="focus-visible:ring-ring/50 block size-36 overflow-hidden rounded-xl transition-opacity duration-150 outline-none hover:opacity-90 focus-visible:ring-[3px]"
      >
        {/* Puede ser un data URL, que `next/image` no optimiza. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt=""
          className="image-outline size-full rounded-xl object-cover"
        />
      </button>
      <ReceiptViewer
        url={isOpen ? url : null}
        onClose={() => setIsOpen(false)}
        title="Foto que enviaste"
      />
    </>
  );
}

export const AssistantMessage = memo(function AssistantMessage({
  message,
  isWriting,
  ...approvals
}: Approvals & {
  message: ChatUIMessage;
  /** La respuesta sigue llegando. */
  isWriting: boolean;
}) {
  return (
    <div className="space-y-4">
      <span className="sr-only">Asistente: </span>
      {message.parts.map((part, index) => {
        if (part.type === "text") {
          return part.text.trim() ? (
            <div
              key={index}
              className="chat-enter text-title space-y-4 leading-6 text-pretty [overflow-wrap:anywhere]"
            >
              <Markdown
                allowedElements={ALLOWED}
                unwrapDisallowed
                components={COMPONENTS}
              >
                {part.text}
              </Markdown>
            </div>
          ) : null;
        }

        return isStaticToolUIPart(part) ? (
          <ToolPart
            key={part.toolCallId}
            part={part}
            role={lookupRole(message.parts, index, isWriting)}
            {...approvals}
          />
        ) : null;
      })}
    </div>
  );
});
