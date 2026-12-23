"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export default function UserInfo() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!user) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 20,
        right: 20,
        background: "#111",
        padding: "10px",
        borderRadius: "10px",
      }}
    >
      {user.user_metadata.avatar_url && <Image unoptimized alt="" height={40}
        src={user.user_metadata.avatar_url}
        width={40}
        style={{ borderRadius: "50%" }}
      />}

      <p>{user.user_metadata.full_name}</p>
    </div>
  );
}