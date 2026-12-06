import Link from "next/link";

export default function Forbidden() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
      <h1 className="text-xl font-semibold">Akses ditolak</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Anda tidak memiliki hak untuk membuka halaman ini.
      </p>
      <Link href="/" className="mt-4 text-sm underline">
        Kembali ke Beranda
      </Link>
    </main>
  );
}
