@AGENTS.md

# Vaibhav Wedding Invite
Mobile-first animated wedding invite, Jaipur theme. Separate from
any other project. Stack: Astro, TypeScript, plain CSS.
Everything downloads up front behind the loading screen (logo, gold
bar, percentage); the gate and "Tap to open" appear only once every
file is in memory, so nothing waits on the network afterwards. Keep
that total download lean (about 13 MB now): compress new media before
adding it, and list it in the asset manifest in src/pages/index.astro.
The logo is added in code, never baked into images or video.