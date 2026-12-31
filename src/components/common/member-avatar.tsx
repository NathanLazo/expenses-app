import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { cleanText, initials } from "~/lib/text";
import { cn } from "~/lib/utils";

type MemberAvatarProps = {
  person: { name: string | null; image: string | null; email?: string };
  className?: string;
};

export const personName = (person: { name: string | null; email?: string }) =>
  cleanText(person.name) ?? person.email ?? "Alguien";

export function MemberAvatar({ person, className }: MemberAvatarProps) {
  return (
    <Avatar aria-hidden className={cn("size-7", className)}>
      {person.image ? (
        // Google rechaza sus fotos de perfil si la petición lleva `Referer`.
        <AvatarImage src={person.image} alt="" referrerPolicy="no-referrer" />
      ) : null}
      <AvatarFallback className="text-muted-foreground text-[0.6875rem] font-medium">
        {initials(personName(person))}
      </AvatarFallback>
    </Avatar>
  );
}
