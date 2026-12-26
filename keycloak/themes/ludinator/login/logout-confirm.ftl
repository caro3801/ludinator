<#-- Déconnexion, rewritten from the Keycloak 26.4 base logout-confirm.ftl: same form, ids and skipLink rule. -->
<#import "template.ftl" as layout>
<@layout.registrationLayout; section>
    <#if section = "header">
        ${msg("logoutConfirmTitle")}
    <#elseif section = "form">
        <div id="kc-logout-confirm" class="ds-stack">
            <p>${msg("logoutConfirmHeader")}</p>

            <form action="${url.logoutConfirmAction}" onsubmit="confirmLogout.disabled = true; return true;" method="post">
                <input type="hidden" name="session_code" value="${logoutConfirm.code}">
                <div id="kc-form-buttons" class="ds-stack ds-stack--tight">
                    <button class="ds-button ds-button--primary ds-button--block" name="confirmLogout" id="kc-logout" type="submit">${msg("doLogout")}</button>
                </div>
            </form>

            <#if !logoutConfirm.skipLink && (client.baseUrl)?has_content>
                <p id="kc-info-message" class="kc-login__link"><a href="${client.baseUrl}">${kcSanitize(msg("backToApplication"))?no_esc}</a></p>
            </#if>
        </div>
    </#if>
</@layout.registrationLayout>
