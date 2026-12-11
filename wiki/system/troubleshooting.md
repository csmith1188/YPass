# Troubleshooting

- Config error on boot: read the aggregated `Invalid configuration` list.
- Ready 503: database or required Redis is down. Seq/email failures should not do this.
- Formbar login loops: confirm `FORMBAR_REDIRECT_URI` matches the Formbar app registration exactly.
- Formbar `The requested endpoint, /api/v1/oauth/authorize…, does not exist`: you hit Formbar's API, not the login page. Set `FORMBAR_OAUTH_MODE=legacy_redirect` and restart. That mode uses `/oauth?redirectURL=`.
- CSRF errors: the page must be loaded over the same site so the CSRF cookie is sent.
- SQLite cluster error: set `WEB_CONCURRENCY=1` or switch to PostgreSQL.
- Native module build errors on Windows: install the Visual Studio C++ build tools, or use WSL/Ubuntu for parity with production.

## Print a Temp ID

Install DYMO Connect for Desktop, including its Web Service, on the computer connected to the LabelWriter. Load the shipping-label stock used by `Template.dymo`. Use an HTTPS address for the deployed YPass site and allow local network access when the browser prompts. [DYMO software and drivers](https://www.dymo.com/user-guide.html)

From the manager or teacher dashboard, open **Print Temp ID**, enter the name and barcode number, and optionally drop or choose a replacement photo. Click **Print**. When several LabelWriters are available, choose the printer and click **Print** again. The browser sends the label directly to the workstation's DYMO Connect service.

On Windows, if the browser reports `ERR_CONNECTION_REFUSED`, open **DYMO Connect Web Service** from the Start menu. Check the notification area for its icon and choose **Diagnose** to confirm it is listening. If Diagnose succeeds and YPass still cannot connect, check the browser's local network permission for the site. If the service cannot see the printer, confirm the LabelWriter appears in DYMO Connect for Desktop and is powered on. [DYMO Web Service troubleshooting](https://help.dymo.com/s/article/What-should-I-know-when-using-the-DYMO-SDK?language=en_US)
