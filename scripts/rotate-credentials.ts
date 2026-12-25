import { execSync } from "node:child_process";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { Client } from "pg";

async function promptHidden(label: string): Promise<string> {
    output.write(label);
    let value = "";
    try {
        execSync("stty -echo", { stdio: "inherit" });
        const rl = readline.createInterface({ input, output, terminal: false });
        value = (await rl.question("")).trim();
        rl.close();
    } finally {
        try {
            execSync("stty echo", { stdio: "inherit" });
        } catch {
            // ignore if non-tty
        }
        output.write("\n");
    }
    return value;
}

async function main() {
    const dbUrl = Bun.env.DATABASE_URL;
    if (!dbUrl) {
        console.error("DATABASE_URL tidak ditemukan di .env");
        process.exit(1);
    }

    const client = new Client({ connectionString: dbUrl });
    await client.connect();

    try {
        const res = await client.query<{
            id: string;
            name: string;
            member_label: string;
            email: string;
        }>(
            `SELECT id, name, member_label, email
             FROM users
             WHERE is_active = true
             ORDER BY created_on ASC`,
        );

        if (res.rows.length === 0) {
            console.log("Tidak ada user aktif.");
            return;
        }

        const rl = readline.createInterface({ input, output });
        console.log("\n=== Ganti Password & PIN TV ===");
        res.rows.forEach((u, idx) => {
            console.log(`${idx + 1}. ${u.name} (${u.member_label}) - ${u.email} [${u.id}]`);
        });
        console.log("A. Semua user di atas satu per satu");

        const choice = (await rl.question("\nPilih nomor atau A: ")).trim().toUpperCase();
        rl.close();

        const targets =
            choice === "A"
                ? res.rows
                : (() => {
                      const idx = Number(choice) - 1;
                      return idx >= 0 && idx < res.rows.length ? [res.rows[idx]] : [];
                  })();

        if (targets.length === 0) {
            console.log("Pilihan tidak valid, dibatalkan.");
            return;
        }

        for (const user of targets) {
            console.log(`\n--- ${user.name} (${user.member_label}) ---`);
            const pass1 = await promptHidden("Password baru (kosongkan jika tidak diubah): ");
            let newHash: string | null = null;
            if (pass1.length > 0) {
                if (pass1.length < 4 || pass1.length > 128) {
                    console.error("Password harus 4-128 karakter. Dilewati.");
                    continue;
                }
                const pass2 = await promptHidden("Ulangi password baru: ");
                if (pass1 !== pass2) {
                    console.error("Password tidak cocok. Dilewati.");
                    continue;
                }
                newHash = await Bun.password.hash(pass1);
            }

            const newPin = await promptHidden("PIN TV baru (kosongkan jika tidak diubah, maks 16 karakter): ");
            if (newPin.length > 16) {
                console.error("PIN TV maksimal 16 karakter. Dilewati.");
                continue;
            }

            if (!newHash && !newPin) {
                console.log("Tidak ada perubahan untuk user ini.");
                continue;
            }

            const sets: string[] = ["modified_on = NOW()"];
            const params: unknown[] = [];
            if (newHash) {
                params.push(newHash);
                sets.push(`password_hash = $${params.length}`);
            }
            if (newPin) {
                params.push(newPin);
                sets.push(`tv_pin = $${params.length}`);
            }
            params.push(user.id);

            await client.query(
                `UPDATE users SET ${sets.join(", ")} WHERE id = $${params.length}`,
                params,
            );
            console.log(`Tersimpan untuk ${user.name} (${user.member_label}).`);
        }
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error("Gagal:", err instanceof Error ? err.message : err);
    process.exit(1);
});
