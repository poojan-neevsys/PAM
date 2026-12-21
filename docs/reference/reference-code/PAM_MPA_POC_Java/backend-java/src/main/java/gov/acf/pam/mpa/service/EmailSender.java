package gov.acf.pam.mpa.service;

/** Stand-in email sender for the POC. Swap for a Graph/SMTP client in production. */
public interface EmailSender {
    void send(String to, String subject, String body);
}
