package gov.acf.pam.mpa.domain;

import jakarta.persistence.*;

/** GMPA_EMAIL_TEMPLATE — only what the MPA slice needs. */
@Entity
@Table(name = "email_template")
public class EmailTemplate {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    private String name = "";
    private String subject = "";
    @Column(length = 4000)
    private String body = "";

    public EmailTemplate() {}
    public EmailTemplate(String name, String subject, String body) { this.name = name; this.subject = subject; this.body = body; }
    public String getName() { return name; }
    public String getSubject() { return subject; }
    public String getBody() { return body; }
}
