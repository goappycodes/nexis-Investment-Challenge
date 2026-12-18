import { StudentShell } from "@/components/StudentShell";

export default function StudentLayout({ children }: LayoutProps<"/">) {
  return <StudentShell>{children}</StudentShell>;
}
