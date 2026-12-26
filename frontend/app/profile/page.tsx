"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { api, Asset, Busy, Button, date, Notice } from "../common";
import { Avatar, Member, useMember } from "../shell";
type Profile = Member & { total: number; published: number; drafts: number };
export default function ProfilePage() {
  const { update, toast } = useMember();
  const [data, set] = useState<Profile>(),
    [edit, toggle] = useState(false),
    [image, picture] = useState<Asset | null>(),
    [busy, load] = useState(false),
    [error, report] = useState("");
  useEffect(() => {
    api<Profile>("/users/me")
      .then(set)
      .catch((e) => report(e.message));
  }, []);
  if (!data) return error ? <Notice value={error} /> : <Busy />;
  return (
    <section className="max-w-3xl mx-auto">
      <h2 className="mb-7">My Profile</h2>
      <div className="panel space-y-6">
        <div className="profileHead">
          <Avatar name={data.name} image={edit ? image : data.profileImage} />
          <div>
            <h3>{data.name}</h3>
            <p>{data.email}</p>
            <small>Joined {date(data.createdAt)}</small>
          </div>
        </div>
        <Notice value={error} />
        {edit ? (
          <form
            className="space-y-5"
            onSubmit={async (e) => {
              e.preventDefault();
              load(true);
              report("");
              try {
                const member = await api<Profile>(
                  "/users/me",
                  {
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                    profileImage: image ?? null,
                  },
                  "PATCH",
                );
                update(member);
                set(member);
                toggle(false);
                toast("Profile saved");
              } catch (e) {
                report((e as Error).message);
              } finally {
                load(false);
              }
            }}
          >
            <label>
              Full name
              <input
                name="name"
                required
                maxLength={90}
                defaultValue={data.name}
              />
            </label>
            <label>
              Bio
              <textarea
                rows={4}
                maxLength={600}
                name="bio"
                defaultValue={data.bio}
              />
            </label>
            {data.uploads ? (
              <label>
                Profile picture
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const form = new FormData();
                    form.append("image", file);
                    load(true);
                    report("");
                    try {
                      picture(await api<Asset>("/upload/image", form));
                    } catch (e) {
                      report((e as Error).message);
                    } finally {
                      load(false);
                    }
                  }}
                />
              </label>
            ) : (
              <small>
                Profile uploads are disabled until Cloudinary is configured.
              </small>
            )}
            {image && (
              <button
                type="button"
                disabled={busy}
                onClick={() => picture(null)}
              >
                Remove picture
              </button>
            )}
            <div className="flex gap-3">
              <Button disabled={busy}>
                {busy ? "Working…" : "Save changes"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  toggle(false);
                  report("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <>
            <p className="whitespace-pre-wrap">
              {data.bio || "Add a short bio to introduce yourself."}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                picture(data.profileImage);
                toggle(true);
              }}
            >
              Edit Profile
            </Button>
          </>
        )}
      </div>
      <div className="grid grid-cols-3 gap-3 my-6">
        {Object.entries({
          "Total blogs": data.total,
          Published: data.published,
          Drafts: data.drafts,
        }).map(([k, n]) => (
          <div className="stat" key={k}>
            <h2>{n}</h2>
            {k}
          </div>
        ))}
      </div>
      <Button asChild>
        <Link href="/my-blogs">My Blogs →</Link>
      </Button>
    </section>
  );
}
