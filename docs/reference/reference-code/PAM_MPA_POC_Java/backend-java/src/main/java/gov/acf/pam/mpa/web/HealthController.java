package gov.acf.pam.mpa.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

@RestController
public class HealthController {
    @GetMapping("/")
    public Map<String, String> health() {
        return Map.of("service", "PAM MPA POC (Java)", "status", "ok");
    }
}
