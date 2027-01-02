/** The words Swift shows itself (system questions and pickers), in the language of the interface. */
import type { Translator } from '@shared/i18n';
import { host } from './host';

export function sendStrings({ t }: Translator): void {
  host.post('strings', {
    cancel: t('Cancel'),
    close: t('Close'),
    closePopup: t('Close'),
    ok: t('OK'),
    notSaved: t('The file was not saved.'),
    pictureTitle: t('Which picture should the assistant look at?'),
    picturePage: t('The page open in Aether'),
    pictureLibrary: t('Choose from Photos'),
    pictureCamera: t('Take a photo'),
    pickTitle: t('Where is the file?'),
    pickFiles: t('Choose from Files'),
    stopAsking: t('Stop messages from this page'),
    signIn: t('This site asks for a name and a password.'),
    userName: t('User name'),
    password: t('Password'),
    extensionsNeedUpdate: t('Extensions need iOS 18.4 or later.'),
  });
}
