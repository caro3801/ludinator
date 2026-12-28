<#-- Erreur, rewritten from the Keycloak 26.4 base template: the message is a design-system notice. -->
<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false; section>
    <#if section = "header">
        ${kcSanitize(msg("errorTitle"))?no_esc}
    <#elseif section = "form">
        <div id="kc-error-message" class="ds-stack">
            <@layout.notice type="error">${kcSanitize(message.summary)?no_esc}</@layout.notice>
            <#if !skipLink?? && client?? && client.baseUrl?has_content>
                <p class="kc-login__link"><a id="backToApplication" href="${client.baseUrl}">${kcSanitize(msg("backToApplication"))?no_esc}</a></p>
            </#if>
        </div>
    </#if>
</@layout.registrationLayout>
