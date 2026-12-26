<#-- Information, rewritten from the Keycloak 26.4 base template: the message is a design-system notice. -->
<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false; section>
    <#if section = "header">
        <#if messageHeader??>
            ${kcSanitize(msg("${messageHeader}"))?no_esc}
        <#else>
            ${msg("infoTitle")}
        </#if>
    <#elseif section = "form">
        <div id="kc-info-message" class="ds-stack">
            <@layout.notice type="info">${message.summary}<#if requiredActions??><#list requiredActions> : <#items as reqActionItem>${msg("requiredAction.${reqActionItem}")}<#sep>, </#items></#list></#if></@layout.notice>
            <#if !skipLink??>
                <#if pageRedirectUri?has_content>
                    <p class="kc-login__link"><a href="${pageRedirectUri}">${kcSanitize(msg("backToApplication"))?no_esc}</a></p>
                <#elseif actionUri?has_content>
                    <p class="kc-login__link"><a href="${actionUri}">${kcSanitize(msg("proceedWithAction"))?no_esc}</a></p>
                <#elseif (client.baseUrl)?has_content>
                    <p class="kc-login__link"><a href="${client.baseUrl}">${kcSanitize(msg("backToApplication"))?no_esc}</a></p>
                </#if>
            </#if>
        </div>
    </#if>
</@layout.registrationLayout>
