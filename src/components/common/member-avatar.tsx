import { Avatar, AvatarFallback } from "~/components/ui/avatar";
import { cleanText, initials } from "~/lib/text";
import { cn } from "~/lib/utils";

type Person = { name: string | null; email?: string };

export const personName = (person: Person) =>
  cleanText(person.name) ?? person.email ?? "Alguien";

export function MemberAvatar({
  person,
  className,
}: {
  person: Person;
  className?: string;
}) {
  return (
    <Avatar aria-hidden className={cn("size-7", className)}>
      <AvatarFallback className="text-muted-foreground text-[0.6875rem] font-medium">
        {initials(personName(person))}
      </AvatarFallback>
    </Avatar>
  );
}
