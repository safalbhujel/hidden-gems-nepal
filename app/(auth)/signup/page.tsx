import { AuthEntry } from '../AuthEntry';

export default function SignupPage({ searchParams }: PageProps<'/signup'>) {
  return <AuthEntry mode="signup" searchParams={searchParams} />;
}
