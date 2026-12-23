package com.muamalat.mdirect.job;

import com.muamalat.mdirect.service.lead.LeadService;
import org.slf4j.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
    name = "app.jobs.expiry.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class LeadExpiryJob {
  private static final Logger log = LoggerFactory.getLogger(LeadExpiryJob.class);
  private final LeadService service;

  public LeadExpiryJob(LeadService service) {
    this.service = service;
  }

  @EventListener(ApplicationReadyEvent.class)
  @Scheduled(fixedDelayString = "${app.jobs.expiry.fixed-delay:300000}")
  public void run() {
    try {
      int closed = service.closeExpired();
      if (closed > 0) log.info("Closed {} expired leads", closed);
    } catch (RuntimeException e) {
      log.error("Lead expiry job failed: {}", e.getClass().getSimpleName());
    }
  }
}
