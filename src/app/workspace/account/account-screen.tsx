import { AppMain, Avatar, PageHeader } from "@/components/app/ui";
import { Panel, PanelHead, Row } from "@/components/signal/signal-ui";
import { AddTimezoneButton, AvatarUploadButton, DeleteAccountButton } from "./account-actions";
import { SignOutOthersButton } from "./sign-out-others-button";
import { EditableEmailRow, EditableNameRow, EditablePasswordRow } from "./editable-fields";
import { NotificationPreferences } from "./notification-preferences";
import a from "./account-screen.module.css";

export type AccountProps = { name: string; email: string; initials: string; signInMethod: string; isEmailProvider: boolean; disabledNotifications: string[] };

// Your account, across every Creos Labs product: profile, security, email notifications, and deleting the account.
export function AccountScreen({ name, email, initials, signInMethod, isEmailProvider, disabledNotifications }: AccountProps) {
  return (
    <AppMain>
      <div className={a.page}>
        <PageHeader eyebrow={name} line1="Your account" sub="One login for every Creos Labs product." />

        <Panel>
          <PanelHead overline="Profile" title="Your name and how we identify you" />
          <EditableNameRow initialValue={name} />
          <Row label="Avatar" action={<AvatarUploadButton />}>
            <Avatar initials={(initials || "?").slice(0, 1)} size={32} />
          </Row>
          <Row label="Time zone" quiet action={<AddTimezoneButton />}>
            Not set
          </Row>
        </Panel>

        <Panel>
          <PanelHead overline="Security" title="How you sign in" sub="And where you’re signed in from." />
          <Row label="Sign-in method">{signInMethod}</Row>
          <EditableEmailRow initialValue={email} />
          {isEmailProvider && <EditablePasswordRow />}
          <Row label="Sessions" action={<SignOutOthersButton />}>
            This device
          </Row>
        </Panel>

        <Panel>
          <PanelHead overline="Notifications" title="Email notifications" sub="Choose what Outlier and Signal can email you about." />
          <NotificationPreferences initialDisabled={disabledNotifications} />
        </Panel>

        <Panel>
          <PanelHead flat overline="Danger zone" title="Delete account" sub="This can’t be undone. We’ll email a copy of your data before it’s deleted." action={<DeleteAccountButton />} />
        </Panel>
      </div>
    </AppMain>
  );
}
