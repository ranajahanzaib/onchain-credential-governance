import { Suspense } from "react";
import { Console } from "../../components/console";
export default function Page() {
  return (
    <Suspense fallback={<p>Loading workspace…</p>}>
      <Console />
    </Suspense>
  );
}
