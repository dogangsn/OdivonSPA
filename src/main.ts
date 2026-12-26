import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { capturePasswordCode } from './app/core/auth/password-links';

capturePasswordCode();

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
