export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="font-display text-3xl font-bold text-text">MIR EdTech</h1>
          <p className="mt-1 text-sm text-text-muted">Tu preparación MIR, offline-first.</p>
        </div>
        {children}
      </div>
    </main>
  );
}
