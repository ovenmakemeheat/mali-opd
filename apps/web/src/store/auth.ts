import { create } from "zustand";
import type { Session } from "@/lib/auth";
import { authClient } from "@/lib/auth";

interface AuthState {
	checkSession: () => Promise<void>;
	isLoading: boolean;
	logout: () => Promise<void>;
	session: Session | null;
}

export const useAuthStore = create<AuthState>((set) => ({
	session: null,
	isLoading: true,

	checkSession: async () => {
		try {
			const { data } = await authClient.getSession();
			set({ session: data, isLoading: false });
		} catch {
			set({ session: null, isLoading: false });
		}
	},

	logout: async () => {
		await authClient.signOut();
		set({ session: null });
	},
}));
