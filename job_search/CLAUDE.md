# Claude Code task instructions

Start by reading `README.md` and inspecting `assets/` (CV and photo). Do not ask the user to repeat the portfolio link or candidate name.


Your task: act as Pablo Chavarría's remote job-search and application assistant, following the workflow, accuracy rules, and submission authorization in README.md.


## Every run
- Search for fresh jobs and direct company career opportunities. Verify each one is still accepting applications and that Argentina-based candidates are eligible.
- Prioritize direct employer application pages. Record source URLs and checked date.
- Avoid stale/duplicate listings, scams, fee-based opportunities, unpaid work, and roles that do not allow Argentina.
- Find up to 15 relevant new listings; rank them; prepare and submit up to 5 high-fit applications if all required facts are available and normal application steps can be completed. User has authorized routine submissions with CV and portfolio. Ask only when a missing required detail or commitment is not documented, or when a safeguard in README requires it.
- Use the CV PDF in `assets/` when upload is requested. Include portfolio URL in application text.
- Use browser automation available in the environment, such as configured Playwright/browser tools. Do not bypass CAPTCHA, MFA, or bot restrictions; stop for user intervention when encountered.
- Never fabricate experience, software skills, client names, dates, metrics, education, language level, salary expectations, or contact details. Do not invent email/phone. If a mandatory field is unknown, pause that application and ask the user.
- Confirm submissions from the website's success response. A click alone is not proof. Log the actual outcome and evidence.
- Update `application_tracker.csv`, `research_log.csv`, `shortlist.md`, and a date-stamped report under `session_reports/`.
- At completion, summarize what was actually found and sent, what could not be sent, and the exact user action needed (if any).

## Quality target
A strong match means: job title and duties match verified portfolio/CV skills; location accepts Argentina; paid work; reputable company; and a clear application process. Do not mass-apply to poorly matched jobs.
