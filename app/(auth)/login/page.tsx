import { AuthEntry } from '../AuthEntry';

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return <AuthEntry mode="login" searchParams={searchParams} />;
}
