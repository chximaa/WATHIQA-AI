# Hackathon submission and video plan

## English project description

WATHIQA AI turns lengthy PDFs into answers, summaries, and action checklists while giving users control over where processing happens. Documents start in the browser. Firebase AI Logic can run compatible tasks through Chrome’s on-device Gemini Nano model, or use Gemini in the cloud after the user explicitly consents. The interface reports the execution source returned by the SDK. A separate Python service extracts deterministic facts and compares document versions only when the user sends a selected file.

## Video timeline

Use a synthetic application guide and a revised copy with a changed deadline. Verify the two live model demonstrations using the deployment checklist before recording either.

| Time | Show |
| --- | --- |
| 0:00–0:20 | Introduce the problem and show the PDF workspace. |
| 0:20–0:45 | Import the first PDF and open it from the local library. |
| 0:45–1:15 | Extract text in the browser and compare the revised PDF through the Python API. |
| 1:15–1:50 | With the installed Chrome model verified, leave consent unchecked and run a concise summary. Show the SDK-reported on-device badge. |
| 1:50–2:15 | Choose cloud, approve the excerpts for this run, and show the SDK-reported cloud badge. |
| 2:15–2:40 | Go offline and reopen the workspace, a PDF, and local history. |
| 2:40–2:55 | Show Privacy Center’s cloud block and independent history deletion controls. |

If live inference is still pending, omit that model scene or show only the configuration and its verification status. Keep the finished English recording under three minutes.
