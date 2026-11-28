# Privacy and offline behavior

- **Browser** — Original PDFs, names, and local analysis responses use IndexedDB on the current origin. Other users with access to the same browser profile can open this storage. Deleting a PDF and clearing analysis history are separate actions. Export important files before clearing site data.
- **Python** — The extraction and comparison controls identify the API before sending a copy of the selected PDF or PDFs. The API returns results for that request and closes the transient upload. Hosting infrastructure can retain ordinary request metadata according to its configuration.
- **On-device AI** — PDF.js and the Chrome model use local data. Local requests use Chrome directly and keep their context within the browser. The initial model download requires a connection.
- **Cloud AI** — A signed-in user must approve each request that can reach cloud Gemini. The app includes selected text and any written question in the request. Users can block future cloud AI in Privacy Center. The app rechecks that setting and the signed-in account before sending a cloud request. Cancellation discards a pending result and cannot retract previously transmitted data.
- **Firebase history** — The user can sync a specific run’s task, execution source and sync timestamp. Firestore rules allow only the owner to read or delete that history. Clearing local history leaves Firebase records available until the owner clears them separately.
- **Offline** — A successful first load of the production build installs a shell cache. With browser storage intact, offline browsing, PDF preview and download, local extraction, deletion, and browser history remain available. A compatible installed model can serve local tasks. Python, cloud AI, new sign-in, and Firestore synchronization need a connection. The service worker only caches the application shell and its built assets.

App Check and Authentication requests can exchange environment or session information with Firebase when the project is configured. These background services are separate from PDF and prompt submission.

[Firebase AI Logic data terms](https://firebase.google.com/docs/ai-logic/faq-and-troubleshooting)
