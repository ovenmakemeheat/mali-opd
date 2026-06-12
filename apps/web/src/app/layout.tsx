import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "../index.css";
import Header from "@/components/header";
import Providers from "@/components/providers";

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

const sarabun = localFont({
	src: [
		{
			path: "../fonts/Sarabun/Sarabun-Thin.ttf",
			weight: "100",
		},
		{
			path: "../fonts/Sarabun/Sarabun-ExtraLight.ttf",
			weight: "200",
		},
		{
			path: "../fonts/Sarabun/Sarabun-Light.ttf",
			weight: "300",
		},
		{
			path: "../fonts/Sarabun/Sarabun-Regular.ttf",
			weight: "400",
		},
		{
			path: "../fonts/Sarabun/Sarabun-Medium.ttf",
			weight: "500",
		},
		{
			path: "../fonts/Sarabun/Sarabun-SemiBold.ttf",
			weight: "600",
		},
		{
			path: "../fonts/Sarabun/Sarabun-Bold.ttf",
			weight: "700",
		},
		{
			path: "../fonts/Sarabun/Sarabun-ExtraBold.ttf",
			weight: "800",
		},
	],
	variable: "--font-sans",
});

const syne = localFont({
	src: "../fonts/Syne/Syne-ExtraBold.ttf",
	variable: "--font-syne",
	weight: "800",
});

export const metadata: Metadata = {
	title: "MALI - OPD Assistant",
	description: "Ambient OPD Assistant with AI-powered clinical support",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" suppressHydrationWarning>
			<body
				className={`${sarabun.variable} ${geistMono.variable} ${syne.variable} antialiased`}
				suppressHydrationWarning
			>
				<Providers>
					<div className="fixed inset-0 flex flex-col overflow-hidden">
						<Header />
						<main className="min-h-0 flex-1 overflow-hidden">{children}</main>
					</div>
				</Providers>
			</body>
		</html>
	);
}
