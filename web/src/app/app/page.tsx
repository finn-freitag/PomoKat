import { requireUser } from '@/lib/auth/current';

export default async function Dashboard() {
  const user = await requireUser();
  return <div className="container page"><h1>Hallo {user.display_name}</h1></div>;
}
