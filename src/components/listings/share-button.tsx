"use client";

import { Check, Link2, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z" />
    </svg>
  );
}

export { WhatsAppIcon };

/** Share a listing: native share sheet on phones, WhatsApp and copy-link everywhere. */
export function ShareButton({ title, price, path }: { title: string; price: string; path: string }) {
  const [copied, setCopied] = useState(false);

  function url() {
    return `${window.location.origin}${path}`;
  }

  async function nativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `${title} — ${price} on CampusCycle`, url: url() });
        return;
      } catch {
        return; // user cancelled
      }
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-11">
          <Share2 data-icon="inline-start" />
          Share
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${title} — ${price} on CampusCycle: `)}`}
            onClick={(e) => {
              e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(`${title} — ${price} on CampusCycle: ${url()}`)}`;
            }}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon className="size-4 text-[#25D366]" /> Share on WhatsApp
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={copy}>
          {copied ? <Check /> : <Link2 />} Copy link
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={nativeShare} className="sm:hidden">
          <Share2 /> More options…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
